"""Analytics for sales tagged as the Colour of the Week promotion.

The source of truth is the existing BillItems ``Reason of Change`` field.  A
line belongs to this report when that field contains ``Colour of the Week``;
matching ignores case and repeated whitespace so minor data-entry differences
do not split the promotion.
"""
from datetime import date
from decimal import Decimal
from typing import Any

from app.data.cache import get_data_cache
from app.data.parser import normalise_item, normalise_shade, parse_decimal
from app.data.schemas import DataSnapshot
from app.services.analytics import (
    _date_range,
    _money,
    _percentage,
    filtered_sales,
)
from app.services.sales import sales_record_value

COLOUR_OF_THE_WEEK = "Colour of the Week"
ZERO = Decimal("0")
HUNDRED = Decimal("100")


def _reason_key(value: Any) -> str:
    return " ".join(str(value or "").split()).casefold()


def _display_name(value: Any, fallback: str) -> str:
    return str(value or "").strip() or fallback


def build_colour_of_week_analytics(
    snapshot: DataSnapshot,
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict[str, Any]:
    """Aggregate tagged, uniquely matched bill lines for a date range."""
    _, _, matched_lines, _ = filtered_sales(
        snapshot,
        start_date,
        end_date,
    )
    catalog_index = snapshot.derived_sales["analytics"]["catalog_index"]
    tagged_lines = [
        (bill, item)
        for bill, item in matched_lines
        if _reason_key(sales_record_value(item, "Reason of Change"))
        == _reason_key(COLOUR_OF_THE_WEEK)
    ]

    groups: dict[tuple[str, str, str], dict[str, Any]] = {}
    bill_keys: set[str] = set()
    unmatched_catalog_item_rows = 0
    invalid_numeric_rows = {
        "invalid_product_total_rows": 0,
        "invalid_recorded_profit_rows": 0,
        "invalid_quantity_rows": 0,
    }
    total_revenue = ZERO
    all_matched_revenue = ZERO

    for _bill, item in matched_lines:
        line_total = parse_decimal(sales_record_value(item, "Total"))
        if line_total is not None:
            all_matched_revenue += line_total

    for bill, item in tagged_lines:
        item_name = str(sales_record_value(item, "Item") or "").strip()
        shade = str(sales_record_value(item, "Shade / Variant") or "").strip()
        product = catalog_index.get((
            normalise_item(item_name),
            normalise_shade(shade),
        ))
        if product is None:
            unmatched_catalog_item_rows += 1
            category = "Unassigned"
            sub_category = None
            item_name = item_name or "Unnamed item"
        else:
            category = _display_name(product.get("category"), "Unassigned")
            sub_category = product.get("sub_category")
            item_name = _display_name(product.get("item"), item_name)
            shade = _display_name(product.get("shade"), shade)

        key = (
            normalise_item(category),
            normalise_item(item_name),
            normalise_shade(shade),
        )
        group = groups.setdefault(key, {
            "category": category,
            "sub_category": sub_category,
            "item": item_name,
            "shade": shade,
            "matched_product_revenue": ZERO,
            "recorded_item_profit": ZERO,
            "quantity_sold": ZERO,
            "bill_keys": set(),
            "line_count": 0,
        })
        group["line_count"] += 1

        bill_key = (
            str(sales_record_value(bill, "Bill No") or "").strip().casefold()
        )
        if bill_key:
            bill_keys.add(bill_key)
            group["bill_keys"].add(bill_key)

        total = parse_decimal(sales_record_value(item, "Total"))
        if total is None:
            invalid_numeric_rows["invalid_product_total_rows"] += 1
        else:
            group["matched_product_revenue"] += total
            total_revenue += total

        profit = parse_decimal(sales_record_value(item, "Profit"))
        if profit is None:
            invalid_numeric_rows["invalid_recorded_profit_rows"] += 1
        else:
            group["recorded_item_profit"] += profit

        quantity = parse_decimal(sales_record_value(item, "Qty"))
        if quantity is None:
            invalid_numeric_rows["invalid_quantity_rows"] += 1
        else:
            group["quantity_sold"] += quantity

    rows = []
    for group in groups.values():
        rows.append({
            "category": group["category"],
            "sub_category": group["sub_category"],
            "item": group["item"],
            "shade": group["shade"],
            "matched_product_revenue": _money(group["matched_product_revenue"]),
            "recorded_item_profit": _money(group["recorded_item_profit"]),
            "recorded_margin_percent": _percentage(
                group["recorded_item_profit"],
                group["matched_product_revenue"],
            ),
            "quantity_sold": _money(group["quantity_sold"]),
            "bill_count": len(group["bill_keys"]),
            "line_count": group["line_count"],
        })
    rows.sort(key=lambda row: (
        -Decimal(row["matched_product_revenue"]),
        -Decimal(row["quantity_sold"]),
        row["item"].casefold(),
        row["shade"].casefold(),
    ))

    units_sold = sum((Decimal(row["quantity_sold"]) for row in rows), ZERO)
    recorded_profit = sum(
        (Decimal(row["recorded_item_profit"]) for row in rows),
        ZERO,
    )
    revenue_share = (
        (
            total_revenue * HUNDRED / all_matched_revenue
        ).quantize(Decimal("0.01"))
        if all_matched_revenue != ZERO
        else None
    )
    average_revenue_per_bill = (
        (total_revenue / len(bill_keys)).quantize(Decimal("0.01"))
        if bill_keys
        else None
    )

    return {
        "status": "completed",
        "reason": COLOUR_OF_THE_WEEK,
        "date_range": _date_range(start_date, end_date),
        "summary": {
            "line_count": len(tagged_lines),
            "bill_count": len(bill_keys),
            "variant_count": len(rows),
            "units_sold": _money(units_sold),
            "matched_product_revenue": _money(total_revenue),
            "recorded_item_profit": _money(recorded_profit),
            "recorded_margin_percent": _percentage(
                recorded_profit,
                total_revenue,
            ),
            "revenue_share_percent": (
                _money(revenue_share) if revenue_share is not None else None
            ),
            "average_revenue_per_bill": (
                _money(average_revenue_per_bill)
                if average_revenue_per_bill is not None
                else None
            ),
        },
        "colours": rows,
        "data_quality": {
            "unmatched_catalog_item_rows": unmatched_catalog_item_rows,
            **invalid_numeric_rows,
        },
    }


def get_colour_of_week_analytics(
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict[str, Any]:
    return build_colour_of_week_analytics(
        get_data_cache().get(),
        start_date,
        end_date,
    )
