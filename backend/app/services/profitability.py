"""Profit waterfall, margin trend, discount leakage, and margin Pareto."""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import Decimal
from typing import Any, Iterable

from app.data.parser import (
    normalise_item,
    normalise_payment_mode,
    normalise_shade,
    parse_decimal,
    parse_indian_date,
)
from app.services.sales import sales_record_value

ZERO = Decimal("0")
PERCENT = Decimal("100")
TWO_PLACES = Decimal("0.01")


def _money(value: Decimal) -> str:
    return str(value)


def _percent(numerator: Decimal, denominator: Decimal) -> str | None:
    if denominator == ZERO:
        return None
    return str((numerator * PERCENT / denominator).quantize(TWO_PLACES))


def _bill_key(bill: dict[str, Any]) -> str:
    return str(sales_record_value(bill, "Bill No") or "").strip().casefold()


def _charge(value: Any) -> Decimal | None:
    if value is None or str(value).strip() == "":
        return ZERO
    return parse_decimal(value)


def _unique_bills(bills: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], dict[str, int]]:
    counts = Counter(_bill_key(bill) for bill in bills if _bill_key(bill))
    unique = []
    quality = {"missing_bill_number": 0, "duplicate_bill_number": 0}
    for bill in bills:
        key = _bill_key(bill)
        if not key:
            quality["missing_bill_number"] += 1
        elif counts[key] > 1:
            quality["duplicate_bill_number"] += 1
        else:
            unique.append(bill)
    return unique, quality


def _selected_bills(
    bills: list[dict[str, Any]],
    selected_groups: list[dict[str, Any]],
    product_filtered: bool,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    unique, quality = _unique_bills(bills)
    if not product_filtered:
        return unique, quality
    selected_keys = {
        key
        for group in selected_groups
        for key in group.get("bill_keys", set())
    }
    return [bill for bill in unique if _bill_key(bill) in selected_keys], quality


def _waterfall_bills(
    bills: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    included = []
    excluded = {
        "invalid_final_total": 0,
        "invalid_total_profit": 0,
        "invalid_courier_charges": 0,
        "invalid_gpay_charges": 0,
    }
    for bill in bills:
        final_total = parse_decimal(sales_record_value(bill, "Final Total"))
        total_profit = parse_decimal(sales_record_value(bill, "Total Profit"))
        courier = _charge(sales_record_value(bill, "Courier Charges"))
        gpay = _charge(sales_record_value(bill, "GPay Charges"))
        if final_total is None:
            excluded["invalid_final_total"] += 1
        elif total_profit is None:
            excluded["invalid_total_profit"] += 1
        elif courier is None:
            excluded["invalid_courier_charges"] += 1
        elif gpay is None:
            excluded["invalid_gpay_charges"] += 1
        else:
            product_revenue = final_total - courier - gpay
            included.append({
                "bill": bill,
                "day": parse_indian_date(sales_record_value(bill, "Date")),
                "collected_revenue": final_total,
                "product_revenue": product_revenue,
                "implied_cogs": product_revenue - total_profit,
                "gross_profit": total_profit,
                "courier_charges": courier,
                "gpay_charges": gpay,
                "profit_after_charges": total_profit - courier - gpay,
            })
    return included, excluded


def _period_starts(start: date, end: date, grain: str) -> Iterable[date]:
    if grain == "daily":
        current = start
        while current <= end:
            yield current
            current += timedelta(days=1)
    elif grain == "weekly":
        current = start
        while current <= end:
            yield current
            current += timedelta(days=7)
    else:
        current = start.replace(day=1)
        while current <= end:
            yield current
            month_index = current.year * 12 + current.month
            current = date(month_index // 12, month_index % 12 + 1, 1)


def _waterfall(
    bills: list[dict[str, Any]],
    selected_groups: list[dict[str, Any]],
    product_filtered: bool,
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, int]]:
    selected, selection_quality = _selected_bills(bills, selected_groups, product_filtered)
    included, excluded = _waterfall_bills(selected)
    excluded = {**selection_quality, **excluded}
    recorded_item_profit = sum(
        (group["recorded_item_profit"] for group in selected_groups),
        ZERO,
    )
    matched_product_revenue = sum(
        (group["matched_product_revenue"] for group in selected_groups),
        ZERO,
    )
    totals = {
        key: sum((row[key] for row in included), ZERO)
        for key in (
            "collected_revenue",
            "product_revenue",
            "implied_cogs",
            "gross_profit",
            "courier_charges",
            "gpay_charges",
            "profit_after_charges",
        )
    }
    response = {
        "bill_count": len(included),
        "excluded_bill_count": sum(excluded.values()),
        "exclusion_reasons": excluded,
        "collected_revenue": _money(totals["collected_revenue"]),
        "product_revenue": _money(totals["product_revenue"]),
        "implied_cogs": _money(totals["implied_cogs"]),
        "gross_profit": _money(totals["gross_profit"]),
        "matched_product_revenue": _money(matched_product_revenue),
        "product_revenue_variance": _money(totals["product_revenue"] - matched_product_revenue),
        "recorded_item_profit": _money(recorded_item_profit),
        "gross_profit_variance": _money(totals["gross_profit"] - recorded_item_profit),
        "courier_charges": _money(totals["courier_charges"]),
        "gpay_charges": _money(totals["gpay_charges"]),
        "profit_after_charges": _money(totals["profit_after_charges"]),
        "net_profit": None,
        "net_profit_status": "unavailable_full_overheads_not_recorded",
        "charges_status": "courier_and_gpay_only",
    }
    return response, included, excluded


def _margin_trend(
    included: list[dict[str, Any]],
    start_date: date | None,
    end_date: date | None,
) -> dict[str, Any]:
    dated = [row for row in included if row["day"] is not None]
    if start_date and end_date:
        range_start, range_end = start_date, end_date
    elif dated:
        range_start = min(row["day"] for row in dated)
        range_end = max(row["day"] for row in dated)
    else:
        return {"grain": "daily", "series": [], "excluded_bill_count": len(included) - len(dated)}

    duration = (range_end - range_start).days + 1
    grain = "daily" if duration <= 62 else "weekly" if duration <= 366 else "monthly"
    buckets: dict[date, dict[str, Decimal]] = {}
    for period_start in _period_starts(range_start, range_end, grain):
        buckets[period_start] = {
            "product_revenue": ZERO,
            "gross_profit": ZERO,
            "profit_after_charges": ZERO,
        }
    for row in dated:
        day = row["day"]
        if grain == "daily":
            period_start = day
        elif grain == "weekly":
            period_start = range_start + timedelta(days=((day - range_start).days // 7) * 7)
        else:
            period_start = day.replace(day=1)
        bucket = buckets[period_start]
        for key in bucket:
            bucket[key] += row[key]

    series = []
    for period_start in _period_starts(range_start, range_end, grain):
        bucket = buckets[period_start]
        series.append({
            "period_start": period_start.isoformat(),
            "product_revenue": _money(bucket["product_revenue"]),
            "gross_profit": _money(bucket["gross_profit"]),
            "margin_percent": _percent(bucket["gross_profit"], bucket["product_revenue"]),
            "profit_after_charges": _money(bucket["profit_after_charges"]),
        })
    return {
        "grain": grain,
        "series": series,
        "excluded_bill_count": len(included) - len(dated),
    }


def _profit_reference_index(snapshot: Any) -> tuple[dict[tuple[str, str], dict[str, Any]], int]:
    rows_by_key: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for row in snapshot.sales["records"].get("Profit", []):
        key = (
            normalise_item(sales_record_value(row, "Item")),
            normalise_shade(sales_record_value(row, "Shade / Variant")),
        )
        if all(key):
            rows_by_key[key].append(row)
    unique = {key: rows[0] for key, rows in rows_by_key.items() if len(rows) == 1}
    duplicate_count = sum(len(rows) - 1 for rows in rows_by_key.values() if len(rows) > 1)
    return unique, duplicate_count


def _catalog_index(snapshot: Any) -> dict[tuple[str, str], dict[str, Any]]:
    precomputed = snapshot.derived_sales.get("analytics", {}).get("catalog_index")
    if precomputed is not None:
        return precomputed
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for product in snapshot.catalog.get("products", []):
        key = (normalise_item(product.get("item")), normalise_shade(product.get("shade")))
        grouped[key].append(product)
    return {key: rows[0] for key, rows in grouped.items() if len(rows) == 1}


def _discount_leakage(
    snapshot: Any,
    matched_lines: list[tuple[dict[str, Any], dict[str, Any]]],
    category: str | None,
    item: str | None,
) -> dict[str, Any]:
    references, duplicate_references = _profit_reference_index(snapshot)
    catalog = _catalog_index(snapshot)
    totals = {
        "expected_revenue": ZERO,
        "sold_revenue": ZERO,
        "discount_leakage": ZERO,
        "premium_revenue": ZERO,
    }
    reasons = {
        "missing_or_ambiguous_reference": 0,
        "unsupported_payment_mode": 0,
        "missing_or_invalid_list_price": 0,
        "invalid_sold_price": 0,
        "invalid_quantity": 0,
        "invalid_line_total": 0,
    }
    products: dict[tuple[str, str, str], dict[str, Any]] = {}
    matched_count = 0
    for bill, line in matched_lines:
        item_name = str(sales_record_value(line, "Item") or "").strip()
        shade = str(sales_record_value(line, "Shade / Variant") or "").strip()
        key = (normalise_item(item_name), normalise_shade(shade))
        product = catalog.get(key)
        category_name = str(product.get("category") or "").strip() if product else "Unassigned"
        if category and normalise_item(category_name) != normalise_item(category):
            continue
        if item and normalise_item(item_name) != normalise_item(item):
            continue
        reference = references.get(key)
        if reference is None:
            reasons["missing_or_ambiguous_reference"] += 1
            continue
        mode = normalise_payment_mode(sales_record_value(bill, "Payment Mode"))
        if mode not in {"Cash", "GPay"}:
            reasons["unsupported_payment_mode"] += 1
            continue
        list_value = sales_record_value(
            reference,
            "Cash Selling Price" if mode == "Cash" else "GPay Selling Price",
        )
        list_price = parse_decimal(list_value)
        sold_price = parse_decimal(sales_record_value(line, "Price"))
        quantity = parse_decimal(sales_record_value(line, "Qty"))
        sold_total = parse_decimal(sales_record_value(line, "Total"))
        if list_price is None:
            reasons["missing_or_invalid_list_price"] += 1
        elif sold_price is None:
            reasons["invalid_sold_price"] += 1
        elif quantity is None:
            reasons["invalid_quantity"] += 1
        elif sold_total is None:
            reasons["invalid_line_total"] += 1
        else:
            matched_count += 1
            expected = list_price * quantity
            variance = expected - sold_total
            discount = max(variance, ZERO)
            premium = max(-variance, ZERO)
            totals["expected_revenue"] += expected
            totals["sold_revenue"] += sold_total
            totals["discount_leakage"] += discount
            totals["premium_revenue"] += premium
            product_key = (normalise_item(category_name), key[0], key[1])
            aggregate = products.setdefault(product_key, {
                "category": category_name or "Unassigned",
                "item": item_name,
                "shade": shade,
                "expected_revenue": ZERO,
                "sold_revenue": ZERO,
                "discount_leakage": ZERO,
                "premium_revenue": ZERO,
                "quantity_sold": ZERO,
                "line_count": 0,
            })
            aggregate["expected_revenue"] += expected
            aggregate["sold_revenue"] += sold_total
            aggregate["discount_leakage"] += discount
            aggregate["premium_revenue"] += premium
            aggregate["quantity_sold"] += quantity
            aggregate["line_count"] += 1

    rows = []
    for aggregate in products.values():
        rows.append({
            "category": aggregate["category"],
            "item": aggregate["item"],
            "shade": aggregate["shade"],
            "expected_revenue": _money(aggregate["expected_revenue"]),
            "sold_revenue": _money(aggregate["sold_revenue"]),
            "discount_leakage": _money(aggregate["discount_leakage"]),
            "premium_revenue": _money(aggregate["premium_revenue"]),
            "net_variance": _money(aggregate["expected_revenue"] - aggregate["sold_revenue"]),
            "leakage_percent": _percent(aggregate["discount_leakage"], aggregate["expected_revenue"]),
            "quantity_sold": _money(aggregate["quantity_sold"]),
            "line_count": aggregate["line_count"],
        })
    rows.sort(key=lambda row: (-Decimal(row["discount_leakage"]), row["item"].casefold(), row["shade"].casefold()))
    return {
        "reference_basis": "current_profit_sheet_list_prices",
        "matched_line_count": matched_count,
        "excluded_line_count": sum(reasons.values()),
        "duplicate_reference_records": duplicate_references,
        "exclusion_reasons": reasons,
        "expected_revenue": _money(totals["expected_revenue"]),
        "sold_revenue": _money(totals["sold_revenue"]),
        "discount_leakage": _money(totals["discount_leakage"]),
        "premium_revenue": _money(totals["premium_revenue"]),
        "net_variance": _money(totals["expected_revenue"] - totals["sold_revenue"]),
        "leakage_percent": _percent(totals["discount_leakage"], totals["expected_revenue"]),
        "products": rows,
    }


def _margin_pareto(selected_groups: list[dict[str, Any]]) -> dict[str, Any]:
    ranked = sorted(
        selected_groups,
        key=lambda group: (-group["recorded_item_profit"], group["item"].casefold(), group["shade"].casefold()),
    )
    total_profit = sum((group["recorded_item_profit"] for group in ranked), ZERO)
    running = ZERO
    rows = []
    for group in ranked:
        running += group["recorded_item_profit"]
        rows.append({
            "category": group["category"],
            "item": group["item"],
            "shade": group["shade"],
            "matched_product_revenue": _money(group["matched_product_revenue"]),
            "recorded_item_profit": _money(group["recorded_item_profit"]),
            "recorded_margin_percent": _percent(group["recorded_item_profit"], group["matched_product_revenue"]),
            "cumulative_profit_percent": _percent(running, total_profit),
        })
    return {
        "total_profit": _money(total_profit),
        "product_count": len(rows),
        "products": rows,
    }


def compute_profitability_metrics(
    snapshot: Any,
    bills: list[dict[str, Any]],
    matched_lines: list[tuple[dict[str, Any], dict[str, Any]]],
    selected_groups: list[dict[str, Any]],
    start_date: date | None,
    end_date: date | None,
    category: str | None,
    item: str | None,
) -> dict[str, Any]:
    product_filtered = bool(category or item)
    waterfall, included, excluded = _waterfall(bills, selected_groups, product_filtered)
    margin_trend = _margin_trend(included, start_date, end_date)
    margin_trend["excluded_bill_count"] += sum(excluded.values())
    return {
        "waterfall": waterfall,
        "margin_trend": margin_trend,
        "discount_leakage": _discount_leakage(snapshot, matched_lines, category, item),
        "margin_pareto": _margin_pareto(selected_groups),
    }
