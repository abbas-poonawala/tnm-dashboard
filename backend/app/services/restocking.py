"""Rule-based low-stock detection and demand-aware restock suggestions.

Location thresholds preserve the Hooks Apps Script workflow. Smart quantities
use sales velocity, stock age, and incoming stock, and always remain editable
in the dashboard. This service never writes back to the workbook.
"""
from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_CEILING
from typing import Any

from app.data.cache import get_data_cache
from app.data.parser import (
    normalise_item,
    normalise_shade,
    parse_decimal,
    parse_indian_date,
)
from app.services.analytics import (
    _data_quality,
    _date_range,
    _groups_for_snapshot,
    filtered_sales,
)
from app.services.sales import sales_record_value

ZERO = Decimal("0")
ONE = Decimal("1")
PERCENT = Decimal("100")
TWO_PLACES = Decimal("0.01")
DEFAULT_THRESHOLD = 2
DEFAULT_LEAD_TIME_DAYS = 7
DEFAULT_COVER_DAYS = 14
DEFAULT_SAFETY_DAYS = 3
DEFAULT_DEAD_STOCK_DAYS = 90

RECOMMENDATION_RANK = {
    "restock_now": 0,
    "move_stock": 1,
    "small_refill": 2,
    "review": 3,
    "no_action": 4,
}


def _decimal(value: Any) -> Decimal | None:
    if value is None or str(value).strip() == "":
        return None
    try:
        number = Decimal(str(value).replace(",", ""))
    except Exception:
        return None
    return number if number.is_finite() else None


def _number(value: Decimal | int | float | None) -> int | float | None:
    if value is None:
        return None
    number = value if isinstance(value, Decimal) else Decimal(str(value))
    return int(number) if number == number.to_integral_value() else float(number)


def _two_places(value: Decimal | None) -> str | None:
    return str(value.quantize(TWO_PLACES)) if value is not None else None


def _days(start: date | None, end: date | None, snapshot: Any) -> int:
    if start and end:
        return (end - start).days + 1
    known = [
        day for day in snapshot.derived_sales["analytics"]["bills_by_date"]
        if day is not None
    ]
    return (max(known) - min(known)).days + 1 if known else 0


def _key(item: Any, shade: Any) -> tuple[str, str]:
    return normalise_item(item), normalise_shade(shade)


def _field(row: dict[str, Any], *names: str) -> Any:
    for name in names:
        key = "".join(ch for ch in name.casefold() if ch.isalnum())
        if key in row and str(row[key]).strip():
            return row[key]
    return None


def _supplier_mappings(snapshot: Any) -> dict[tuple[str, str, str, str], dict[str, Any]]:
    return {
        (
            normalise_item(mapping.get("category")),
            normalise_item(mapping.get("sub_category")),
            normalise_item(mapping.get("article_name")),
            normalise_shade(mapping.get("shade_variants")),
        ): mapping
        for mapping in snapshot.suppliers.get("article_mappings", [])
        if not mapping.get("duplicate")
    }


def _sales_activity(
    snapshot: Any,
    start: date | None,
    end: date | None,
    *,
    include_last_sale: bool = True,
) -> tuple[
    dict[tuple[str, str, str], Decimal],
    dict[tuple[str, str], date],
    dict[str, int],
]:
    groups, unmatched, invalid = _groups_for_snapshot(snapshot, start, end)
    units: dict[tuple[str, str, str], Decimal] = defaultdict(lambda: ZERO)
    for group in groups.values():
        key = (
            normalise_item(group.get("category")),
            normalise_item(group.get("item")),
            normalise_shade(group.get("shade")),
        )
        units[key] += Decimal(group["quantity_sold"])

    last_sale: dict[tuple[str, str], date] = {}
    workspace, _, lines, date_quality = filtered_sales(snapshot, None, None)
    if include_last_sale:
        seen_bills: set[str] = set()
        for bill, item in lines:
            bill_key = str(sales_record_value(bill, "Bill No") or "").strip().casefold()
            if bill_key and bill_key in seen_bills:
                continue
            if bill_key:
                seen_bills.add(bill_key)
            sold_on = parse_indian_date(sales_record_value(bill, "Date"))
            if sold_on is None:
                continue
            key = _key(
                sales_record_value(item, "Item"),
                sales_record_value(item, "Shade / Variant"),
            )
            if key not in last_sale or sold_on > last_sale[key]:
                last_sale[key] = sold_on
        date_quality["duplicate_last_sale_bill_rows"] = len(lines) - len(seen_bills)

    quality = _data_quality(workspace, date_quality, unmatched, invalid)
    return units, last_sale, quality


def _incoming_units(snapshot: Any) -> dict[tuple[str, str], Decimal]:
    incoming: dict[tuple[str, str], Decimal] = defaultdict(lambda: ZERO)
    for row in snapshot.incoming_log:
        item = _field(row, "Item", "Product", "Article")
        shade = _field(row, "Shade / Variant", "Shade", "Variant")
        quantity = parse_decimal(_field(row, "Qty", "Quantity", "Received Qty", "Units"))
        if item and quantity is not None and quantity > ZERO:
            incoming[_key(item, shade)] += quantity
    return incoming


def _round_packets(quantity: Decimal, packet_size: int | None) -> Decimal:
    if packet_size and packet_size > 1:
        packets = (quantity / Decimal(packet_size)).to_integral_value(
            rounding=ROUND_CEILING,
        )
        return packets * Decimal(packet_size)
    return quantity.to_integral_value(rounding=ROUND_CEILING)


def _source(
    hook_low: bool,
    loft_units: Decimal,
    bhiwandi_units: Decimal,
    threshold: int,
) -> tuple[str, str]:
    loft_low = loft_units < threshold
    bhiwandi_low = bhiwandi_units < threshold
    if not hook_low:
        return "none", "Hook stock is at or above the minimum."
    if not loft_low and not bhiwandi_low:
        return "loft_or_bhiwandi", "Choose loft or Bhiwandi."
    if not loft_low:
        return "loft", "Refill from the loft."
    if not bhiwandi_low:
        return "bhiwandi", "Fetch from Bhiwandi."
    return "supplier", "Contact the supplier."


def get_restock_analysis(
    start_date: date | None = None,
    end_date: date | None = None,
    search: str | None = None,
    category: str | None = None,
    threshold: int = DEFAULT_THRESHOLD,
    lead_time_days: int = DEFAULT_LEAD_TIME_DAYS,
    cover_days: int = DEFAULT_COVER_DAYS,
    safety_days: int = DEFAULT_SAFETY_DAYS,
    dead_stock_days: int = DEFAULT_DEAD_STOCK_DAYS,
    as_of: date | None = None,
) -> dict[str, Any]:
    """Return every low location plus ranked, explainable suggestions.

    A location is low when it is strictly below ``threshold`` units. Hook
    packets are not inferred: Hook Stock and UpIND are units; UpPACK and
    Bhiwandi are packets. Missing packet sizes leave backup stock unknown
    rather than silently assuming one packet equals one unit.
    """
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must be on or before end_date.")
    if threshold < 1:
        raise ValueError("threshold must be at least 1.")
    if lead_time_days < 0 or cover_days < 1 or safety_days < 0:
        raise ValueError("Lead time and safety days must be non-negative; cover days must be positive.")
    if dead_stock_days < 1:
        raise ValueError("dead_stock_days must be at least 1.")

    snapshot = get_data_cache().get()
    today = as_of or date.today()
    catalogue = snapshot.valued_catalog.get("products") or snapshot.catalog["products"]
    days = _days(start_date, end_date, snapshot)
    sales, last_sale, quality = _sales_activity(snapshot, start_date, end_date)
    all_sales, _, _ = _sales_activity(snapshot, None, None, include_last_sale=False)
    incoming = _incoming_units(snapshot)
    mappings = _supplier_mappings(snapshot)
    query = normalise_item(search or "")
    category_query = normalise_item(category or "")

    rows: list[dict[str, Any]] = []
    for product in catalogue:
        item = str(product.get("item") or "").strip()
        shade = str(product.get("shade") or "").strip()
        category_name = str(product.get("category") or "").strip() or "Unassigned"
        if category_query and normalise_item(category_name) != category_query:
            continue
        searchable = " ".join(
            str(product.get(field) or "")
            for field in ("item", "shade", "barcode", "alerts")
        )
        if query and query not in normalise_item(searchable):
            continue

        packet_size = product.get("packet_size")
        packet_size = int(packet_size) if packet_size and int(packet_size) > 0 else None
        hook = _decimal(product.get("hook_stock")) or ZERO
        upind = _decimal(product.get("upind")) or ZERO
        uppack = _decimal(product.get("uppack")) or ZERO
        bhiwandi_packets = _decimal(product.get("hook_bhiwandi")) or ZERO
        loft_units = (
            upind + uppack * Decimal(packet_size)
            if packet_size is not None else None
        )
        bhiwandi_units = (
            bhiwandi_packets * Decimal(packet_size)
            if packet_size is not None else None
        )
        total_units = (
            hook + loft_units + bhiwandi_units
            if loft_units is not None and bhiwandi_units is not None else None
        )

        hook_low = hook < threshold
        loft_low = loft_units is not None and loft_units < threshold
        bhiwandi_low = bhiwandi_units is not None and bhiwandi_units < threshold
        stock_known = loft_units is not None and bhiwandi_units is not None
        low_locations = []
        if hook_low:
            low_locations.append("hook")
        if loft_low:
            low_locations.append("loft")
        if bhiwandi_low:
            low_locations.append("bhiwandi")
        # Preserve the Hooks workflow: a healthy hook is not a restock task,
        # even when one of its backup locations is below the threshold.
        if not hook_low:
            continue
        if not low_locations:
            continue

        if not stock_known:
            low_status = "unknown"
        elif len(low_locations) == 3:
            low_status = "all_low"
        elif hook_low and loft_low:
            low_status = "hook_and_loft_low"
        elif hook_low and bhiwandi_low:
            low_status = "hook_and_bhiwandi_low"
        else:
            low_status = f"{low_locations[0]}_low"

        source, source_reason = _source(
            hook_low, loft_units or ZERO, bhiwandi_units or ZERO, threshold,
        )
        if not stock_known:
            source = "review"
            source_reason = "Packet size is missing, so backup stock cannot be calculated."

        mapping = mappings.get((
            normalise_item(category_name),
            normalise_item(product.get("sub_category")),
            normalise_item(item),
            normalise_shade(shade),
        ))
        supplier = mapping.get("selected_supplier") if mapping else None
        product_key = _key(item, shade)
        units_sold = sales.get((
            normalise_item(category_name), normalise_item(item), normalise_shade(shade),
        ), ZERO)
        units_per_day = units_sold / Decimal(days) if days else None
        incoming_units = incoming.get(product_key, ZERO)
        sold_on = last_sale.get(product_key)
        age_days = (today - sold_on).days if sold_on else None
        lifetime_units = all_sales.get((
            normalise_item(category_name), normalise_item(item), normalise_shade(shade),
        ), ZERO)
        is_dead = (
            lifetime_units <= ZERO
            or age_days is None
            or age_days >= dead_stock_days
        )
        days_of_stock = (
            total_units / units_per_day
            if total_units is not None and units_per_day and units_per_day > ZERO
            else None
        )

        warnings = []
        if packet_size is None:
            warnings.append("Packet size is missing; loft, Bhiwandi, and total units are unknown.")
        if product.get("cost_data_status") not in (None, "available"):
            warnings.append("Cost price is missing or ambiguous; estimated cost is unavailable.")
        if supplier is None:
            warnings.append("No selected supplier is mapped to this item and shade.")

        if not stock_known:
            action = "review"
            reason = source_reason
        elif units_per_day is None or units_per_day <= ZERO:
            action = "review"
            reason = (
                "No sales were recorded in the selected period. Check demand "
                "and existing stock before reordering."
            )
        elif is_dead:
            action = "review"
            reason = (
                "No recent sale was found"
                + (f" in the last {age_days} days." if age_days is not None else " for this shade.")
                + " Existing stock may be dead stock; review before buying more."
            )
        elif total_units is not None and days_of_stock is not None and days_of_stock >= Decimal(cover_days):
            action = "small_refill" if source in {"loft", "loft_or_bhiwandi"} else "no_action"
            reason = (
                f"About {_two_places(days_of_stock)} days of stock remain. "
                + ("Only refill the hook from existing backup stock." if action == "small_refill"
                   else "No purchase is suggested yet.")
            )
        else:
            target_units = units_per_day * Decimal(
                lead_time_days + cover_days + safety_days,
            )
            shortage = max(ZERO, target_units - total_units - incoming_units)
            suggested_quantity = _round_packets(shortage, packet_size)
            if source in {"loft", "loft_or_bhiwandi"}:
                action = "move_stock"
                reason = (
                    f"Hook is low, but backup stock can cover demand. Move "
                    f"{_number(suggested_quantity)} units; no purchase is suggested."
                )
            elif source == "supplier" and suggested_quantity > ZERO:
                action = "restock_now"
                reason = (
                    f"Hook, loft, and Bhiwandi are low. Sales average "
                    f"{_two_places(units_per_day)} units/day; restock "
                    f"{_number(suggested_quantity)} units."
                )
            else:
                action = "no_action"
                reason = "Current and incoming stock cover the target period."

        if action == "small_refill":
            display_target = max(threshold, _round_packets(
                units_per_day * Decimal(min(cover_days, 7)), packet_size,
            ))
            suggested_quantity = min(display_target, max(ZERO, loft_units + bhiwandi_units))
        elif action == "move_stock":
            suggested_quantity = min(
                _round_packets(
                    max(threshold, units_per_day * Decimal(cover_days)) - hook,
                    packet_size,
                ),
                (loft_units or ZERO) + (bhiwandi_units or ZERO),
            )
        elif action == "restock_now":
            target_units = units_per_day * Decimal(lead_time_days + cover_days + safety_days)
            suggested_quantity = _round_packets(
                max(ZERO, target_units - total_units - incoming_units), packet_size,
            )
        else:
            suggested_quantity = ZERO

        cost = _decimal(product.get("cost_price"))
        estimated_cost = (
            _two_places(suggested_quantity * cost)
            if cost is not None and action in {"restock_now", "move_stock", "small_refill"}
            else None
        )
        rows.append({
            "key": "|".join((normalise_item(category_name), normalise_item(item), normalise_shade(shade))),
            "category": category_name,
            "sub_category": product.get("sub_category"),
            "item": item,
            "shade": shade,
            "barcode": product.get("barcode"),
            "alerts": str(product.get("alerts") or "").strip() or None,
            "hook_stock": _number(hook),
            "upind": _number(upind),
            "uppack": _number(uppack),
            "hook_bhiwandi": _number(bhiwandi_packets),
            "packet_size": packet_size,
            "loft_units": _number(loft_units),
            "bhiwandi_units": _number(bhiwandi_units),
            "total_stock_units": _number(total_units),
            "incoming_units": _number(incoming_units),
            "low_locations": low_locations,
            "low_status": low_status,
            "suggested_source": source,
            "source_reason": source_reason,
            "supplier": supplier,
            "units_sold": _number(units_sold),
            "lifetime_units_sold": _number(lifetime_units),
            "units_per_day": _two_places(units_per_day),
            "days_of_stock": _two_places(days_of_stock),
            "last_sale_date": sold_on.isoformat() if sold_on else None,
            "age_days": age_days,
            "is_dead_stock": is_dead,
            "recommendation": action,
            "recommendation_reason": reason,
            "suggested_quantity": _number(suggested_quantity),
            "estimated_cost": estimated_cost,
            "warnings": warnings,
        })

    rows.sort(key=lambda row: (
        row["category"].casefold(), row["item"].casefold(), row["shade"].casefold(),
    ))
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        groups[row["category"]].append(row)

    categories = [
        {
            "category": category_name,
            "total": len(group),
            "hook_low": sum("hook" in row["low_locations"] for row in group),
            "loft_low": sum("loft" in row["low_locations"] for row in group),
            "bhiwandi_low": sum("bhiwandi" in row["low_locations"] for row in group),
            "critical": sum(row["recommendation"] == "restock_now" for row in group),
            "items": group,
        }
        for category_name, group in sorted(groups.items(), key=lambda entry: entry[0].casefold())
    ]
    recommendations = sorted(
        (row for row in rows if row["recommendation"] != "no_action"),
        key=lambda row: (
            RECOMMENDATION_RANK[row["recommendation"]],
            -(Decimal(row["units_per_day"] or "0")),
            Decimal(row["days_of_stock"] or "999999"),
            row["category"].casefold(), row["item"].casefold(), row["shade"].casefold(),
        ),
    )
    warnings = list(snapshot.catalog.get("data_quality_warnings", []))
    warnings.extend(
        f"Missing packet size for {row['item']} / {row['shade'] or 'no shade'}; backup stock is unknown."
        for row in rows if row["packet_size"] is None
    )
    return {
        "status": "completed",
        "as_of": today.isoformat(),
        "date_range": _date_range(start_date, end_date),
        "days": days,
        "settings": {
            "threshold": threshold,
            "lead_time_days": lead_time_days,
            "cover_days": cover_days,
            "safety_days": safety_days,
            "dead_stock_days": dead_stock_days,
        },
        "summary": {
            "low_stock_items": len(rows),
            "hook_low": sum("hook" in row["low_locations"] for row in rows),
            "loft_low": sum("loft" in row["low_locations"] for row in rows),
            "bhiwandi_low": sum("bhiwandi" in row["low_locations"] for row in rows),
            "all_low": sum(row["low_status"] == "all_low" for row in rows),
            "unknown_stock": sum(row["low_status"] == "unknown" for row in rows),
            "restock_now": sum(row["recommendation"] == "restock_now" for row in rows),
            "move_stock": sum(row["recommendation"] == "move_stock" for row in rows),
            "small_refill": sum(row["recommendation"] == "small_refill" for row in rows),
            "review": sum(row["recommendation"] == "review" for row in rows),
            "suggested_units": sum(
                (Decimal(str(row["suggested_quantity"] or 0)) for row in rows), ZERO,
            ),
            "estimated_cost": _two_places(sum(
                (Decimal(row["estimated_cost"]) for row in rows if row["estimated_cost"]), ZERO,
            )),
        },
        "categories": categories,
        "recommendations": recommendations,
        "data_quality": quality,
        "data_quality_warnings": warnings,
    }
