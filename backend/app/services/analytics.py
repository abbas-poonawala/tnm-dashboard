from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Any

from app.data.cache import get_data_cache
from app.data.parser import (
    normalise_item,
    normalise_shade,
    parse_decimal,
    parse_indian_date,
)
from app.data.schemas import DataSnapshot
from app.services.sales import (
    aggregate_sales_totals,
    iter_matched_sales_lines,
    sales_record_value,
)

ZERO = Decimal("0")
PERCENT = Decimal("100")


def _validate_date_range(
    start_date: date | None,
    end_date: date | None,
) -> None:
    if start_date is not None and end_date is not None and start_date > end_date:
        raise ValueError("start_date must be on or before end_date.")


def _date_range(
    start_date: date | None,
    end_date: date | None,
) -> dict[str, str | None]:
    return {
        "start_date": start_date.isoformat() if start_date else None,
        "end_date": end_date.isoformat() if end_date else None,
    }


def _is_in_range(
    raw_date: Any,
    start_date: date | None,
    end_date: date | None,
) -> tuple[bool, bool]:
    parsed = parse_indian_date(raw_date)
    if parsed is None:
        return start_date is None and end_date is None, True
    return (
        (start_date is None or parsed >= start_date)
        and (end_date is None or parsed <= end_date),
        False,
    )


def _filtered_sales(
    snapshot: DataSnapshot,
    start_date: date | None,
    end_date: date | None,
) -> tuple[dict[str, Any], list[dict[str, Any]], list[tuple[dict[str, Any], dict[str, Any]]], dict[str, int]]:
    _validate_date_range(start_date, end_date)
    workspace = snapshot.sales
    analytics_data = snapshot.derived_sales.get("analytics", {})
    if "bills_by_date" in analytics_data:
        bills = [
            bill
            for day in _selected_dates(
                analytics_data["bills_by_date"],
                start_date,
                end_date,
            )
            for bill in analytics_data["bills_by_date"][day]
        ]
        matched_lines = [
            line
            for day in _selected_dates(
                analytics_data["matched_lines_by_date"],
                start_date,
                end_date,
            )
            for line in analytics_data["matched_lines_by_date"][day]
        ]
        return (
            workspace,
            bills,
            matched_lines,
            dict(analytics_data["date_quality"]),
        )

    bills = workspace["records"]["Bills"]
    matched_bill_lines = iter_matched_sales_lines(workspace)
    filtered_bills = []
    filtered_lines = []
    unparseable_bill_dates = 0
    unparseable_line_dates = 0

    for bill in bills:
        included, invalid_date = _is_in_range(
            sales_record_value(bill, "Date"),
            start_date,
            end_date,
        )
        unparseable_bill_dates += invalid_date
        if included:
            filtered_bills.append(bill)

    for bill, item in matched_bill_lines:
        included, invalid_date = _is_in_range(
            sales_record_value(bill, "Date"),
            start_date,
            end_date,
        )
        unparseable_line_dates += invalid_date
        if included:
            filtered_lines.append((bill, item))

    return (
        workspace,
        filtered_bills,
        filtered_lines,
        {
            "unparseable_bill_date_rows": unparseable_bill_dates,
            "unparseable_matched_item_date_rows": unparseable_line_dates,
        },
    )


def _catalog_index(
    catalog_products: list[dict[str, Any]],
) -> tuple[dict[tuple[str, str], dict[str, Any]], set[tuple[str, str]]]:
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for product in catalog_products:
        key = (
            normalise_item(product.get("item")),
            normalise_shade(product.get("shade")),
        )
        grouped[key].append(product)

    unique = {
        key: products[0]
        for key, products in grouped.items()
        if len(products) == 1
    }
    ambiguous = {
        key for key, products in grouped.items()
        if len(products) > 1
    }
    return unique, ambiguous


def _catalog_key(item: Any, shade: Any) -> tuple[str, str]:
    return normalise_item(item), normalise_shade(shade)


def _money(value: Decimal) -> str:
    return str(value)


def _percentage(profit: Decimal, revenue: Decimal) -> str | None:
    if revenue == ZERO:
        return None
    return str(
        (profit * PERCENT / revenue).quantize(Decimal("0.01"))
    )


def _data_quality(
    workspace: dict[str, Any],
    date_quality: dict[str, int],
    unmatched_catalog_item_rows: int,
    invalid_numeric_rows: dict[str, int] | None = None,
) -> dict[str, Any]:
    summary = workspace["summary"]
    other_checks = summary["other_checks"]
    invalid_numeric_rows = invalid_numeric_rows or {}
    return {
        "duplicate_bill_numbers": other_checks["duplicate_bill_numbers"],
        "orphan_bill_item_rows": (
            other_checks["items_without_bill_number"]
            + other_checks["items_referencing_unknown_bill"]
        ),
        "reconciliation_warning_count": (
            summary["reconciliation"]["with_residual"]
            + summary["profit_reconciliation"]["mismatch_count"]
        ),
        "unmatched_catalog_item_rows": unmatched_catalog_item_rows,
        **date_quality,
        **invalid_numeric_rows,
    }


def _aggregate_lines(
    matched_lines: list[tuple[dict[str, Any], dict[str, Any]]],
    catalog_index: dict[tuple[str, str], dict[str, Any]],
    line_order: dict[int, int] | None = None,
) -> tuple[dict[tuple[str, str, str], dict[str, Any]], int, dict[str, int]]:
    groups: dict[tuple[str, str, str], dict[str, Any]] = {}
    unmatched_count = 0
    invalid_numeric_rows = {
        "invalid_product_total_rows": 0,
        "invalid_recorded_profit_rows": 0,
        "invalid_quantity_rows": 0,
    }

    for index, (bill, item) in enumerate(matched_lines):
        source_order = (
            line_order.get(id(item), index)
            if line_order is not None
            else index
        )
        item_name = str(sales_record_value(item, "Item") or "").strip()
        shade = str(
            sales_record_value(item, "Shade / Variant") or ""
        ).strip()
        catalog_product = catalog_index.get(_catalog_key(item_name, shade))
        if catalog_product is None:
            unmatched_count += 1
            category = "Unassigned"
            sub_category = None
        else:
            category = (
                str(catalog_product.get("category") or "").strip()
                or "Unassigned"
            )
            sub_category = catalog_product.get("sub_category")
            item_name = str(catalog_product.get("item") or item_name).strip()
            shade = str(catalog_product.get("shade") or shade).strip()

        key = (
            normalise_item(category),
            normalise_item(item_name),
            normalise_shade(shade),
        )
        if key not in groups:
            groups[key] = {
                "category": category,
                "sub_category": sub_category,
                "item": item_name,
                "shade": shade,
                "matched_product_revenue": ZERO,
                "recorded_item_profit": ZERO,
                "quantity_sold": ZERO,
                "bill_keys": set(),
                "line_count": 0,
                "profitable_line_count": 0,
                "loss_line_count": 0,
                "_first_order": source_order,
            }

        group = groups[key]
        group["_first_order"] = min(group["_first_order"], source_order)
        group["line_count"] += 1
        bill_key = str(sales_record_value(bill, "Bill No") or "").strip().casefold()
        if bill_key:
            group["bill_keys"].add(bill_key)

        total = parse_decimal(sales_record_value(item, "Total"))
        if total is None:
            invalid_numeric_rows["invalid_product_total_rows"] += 1
        else:
            group["matched_product_revenue"] += total

        profit = parse_decimal(sales_record_value(item, "Profit"))
        if profit is None:
            invalid_numeric_rows["invalid_recorded_profit_rows"] += 1
        else:
            group["recorded_item_profit"] += profit
            if profit > ZERO:
                group["profitable_line_count"] += 1
            elif profit < ZERO:
                group["loss_line_count"] += 1

        quantity = parse_decimal(sales_record_value(item, "Qty"))
        if quantity is None:
            invalid_numeric_rows["invalid_quantity_rows"] += 1
        else:
            group["quantity_sold"] += quantity

    for group in groups.values():
        group["bill_count"] = len(group["bill_keys"])

    return groups, unmatched_count, invalid_numeric_rows


def build_analytics_precomputation(
    workspace: dict[str, Any],
    catalog_products: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build reusable date and product aggregates for one loaded snapshot."""
    bills_by_date: dict[date | None, list[dict[str, Any]]] = defaultdict(list)
    lines_by_date: dict[
        date | None,
        list[tuple[dict[str, Any], dict[str, Any]]],
    ] = defaultdict(list)
    daily_totals: dict[date | None, dict[str, Any]] = {}
    date_quality = {
        "unparseable_bill_date_rows": 0,
        "unparseable_matched_item_date_rows": 0,
    }

    def daily_bucket(day: date | None) -> dict[str, Any]:
        return daily_totals.setdefault(day, {
            "bill_count": 0,
            "collected_revenue": ZERO,
            "matched_product_revenue": ZERO,
            "recorded_item_profit": ZERO,
            "valid_bill_total_count": 0,
        })

    for bill in workspace["records"]["Bills"]:
        day = parse_indian_date(sales_record_value(bill, "Date"))
        bills_by_date[day].append(bill)
        if day is None:
            date_quality["unparseable_bill_date_rows"] += 1
        bucket = daily_bucket(day)
        bucket["bill_count"] += 1
        total = parse_decimal(sales_record_value(bill, "Final Total"))
        if total is not None:
            bucket["collected_revenue"] += total
            bucket["valid_bill_total_count"] += 1

    all_lines = workspace["matched_bill_lines"]
    line_order = {
        id(item): index
        for index, (_, item) in enumerate(all_lines)
    }
    for bill, item in all_lines:
        day = parse_indian_date(sales_record_value(bill, "Date"))
        lines_by_date[day].append((bill, item))
        if day is None:
            date_quality["unparseable_matched_item_date_rows"] += 1
        bucket = daily_bucket(day)
        total = parse_decimal(sales_record_value(item, "Total"))
        profit = parse_decimal(sales_record_value(item, "Profit"))
        if total is not None:
            bucket["matched_product_revenue"] += total
        if profit is not None:
            bucket["recorded_item_profit"] += profit

    catalog_index, ambiguous_catalog_keys = _catalog_index(catalog_products)
    product_groups_by_date = {}
    for day, lines in lines_by_date.items():
        groups, unmatched_count, invalid_numeric_rows = _aggregate_lines(
            lines,
            catalog_index,
            line_order,
        )
        product_groups_by_date[day] = {
            "groups": groups,
            "unmatched_count": unmatched_count,
            "invalid_numeric_rows": invalid_numeric_rows,
        }

    return {
        "bills_by_date": dict(bills_by_date),
        "matched_lines_by_date": dict(lines_by_date),
        "daily_totals": daily_totals,
        "product_groups_by_date": product_groups_by_date,
        "catalog_index": catalog_index,
        "ambiguous_catalog_keys": ambiguous_catalog_keys,
        "date_quality": date_quality,
    }


def _date_matches(
    day: date | None,
    start_date: date | None,
    end_date: date | None,
) -> bool:
    if day is None:
        return start_date is None and end_date is None
    return (
        (start_date is None or day >= start_date)
        and (end_date is None or day <= end_date)
    )


def _selected_dates(
    buckets: dict[date | None, Any],
    start_date: date | None,
    end_date: date | None,
) -> list[date | None]:
    return [
        day for day in buckets
        if _date_matches(day, start_date, end_date)
    ]


def _combine_product_groups(
    daily_groups: dict[date | None, dict[str, Any]],
    start_date: date | None,
    end_date: date | None,
) -> tuple[dict[tuple[str, str, str], dict[str, Any]], int, dict[str, int]]:
    groups: dict[tuple[str, str, str], dict[str, Any]] = {}
    unmatched_count = 0
    invalid_numeric_rows = {
        "invalid_product_total_rows": 0,
        "invalid_recorded_profit_rows": 0,
        "invalid_quantity_rows": 0,
    }
    additive_fields = (
        "matched_product_revenue",
        "recorded_item_profit",
        "quantity_sold",
        "line_count",
        "profitable_line_count",
        "loss_line_count",
    )

    for day in _selected_dates(daily_groups, start_date, end_date):
        daily = daily_groups[day]
        unmatched_count += daily["unmatched_count"]
        for field in invalid_numeric_rows:
            invalid_numeric_rows[field] += daily["invalid_numeric_rows"][field]
        for key, source in daily["groups"].items():
            target = groups.get(key)
            if target is None:
                target = dict(source)
                target["bill_keys"] = set(source["bill_keys"])
                groups[key] = target
                continue
            for field in additive_fields:
                target[field] += source[field]
            target["bill_keys"].update(source["bill_keys"])
            if source["_first_order"] < target["_first_order"]:
                for field in ("category", "sub_category", "item", "shade"):
                    target[field] = source[field]
                target["_first_order"] = source["_first_order"]

    for group in groups.values():
        group["bill_count"] = len(group["bill_keys"])
    return groups, unmatched_count, invalid_numeric_rows


def _catalog_index_for_snapshot(
    snapshot: DataSnapshot,
) -> tuple[dict[tuple[str, str], dict[str, Any]], set[tuple[str, str]]]:
    analytics_data = snapshot.derived_sales.get("analytics", {})
    if "catalog_index" in analytics_data:
        return (
            analytics_data["catalog_index"],
            analytics_data["ambiguous_catalog_keys"],
        )
    return _catalog_index(snapshot.catalog["products"])


def _groups_for_snapshot(
    snapshot: DataSnapshot,
    matched_lines: list[tuple[dict[str, Any], dict[str, Any]]],
    catalog_index: dict[tuple[str, str], dict[str, Any]],
    start_date: date | None,
    end_date: date | None,
) -> tuple[dict[tuple[str, str, str], dict[str, Any]], int, dict[str, int]]:
    analytics_data = snapshot.derived_sales.get("analytics", {})
    daily_groups = analytics_data.get("product_groups_by_date")
    if daily_groups is None:
        return _aggregate_lines(matched_lines, catalog_index)
    return _combine_product_groups(daily_groups, start_date, end_date)


def _totals_for_snapshot(
    snapshot: DataSnapshot,
    bills: list[dict[str, Any]],
    matched_lines: list[tuple[dict[str, Any], dict[str, Any]]],
    start_date: date | None,
    end_date: date | None,
) -> tuple[dict[str, Decimal | int], dict[date, dict[str, Any]]]:
    daily_totals = snapshot.derived_sales.get("analytics", {}).get(
        "daily_totals"
    )
    if daily_totals is None:
        totals = aggregate_sales_totals(
            bills,
            [item for _, item in matched_lines],
            matched_lines,
        )
        return totals, {}

    totals: dict[str, Decimal | int] = {
        "collected_revenue": ZERO,
        "product_revenue_all_item_rows": ZERO,
        "product_revenue_matched_bills": ZERO,
        "recorded_item_profit": ZERO,
        "bills_with_valid_final_totals": 0,
    }
    daily = {}
    for day in _selected_dates(daily_totals, start_date, end_date):
        values = daily_totals[day]
        if day is not None:
            daily[day] = values
        totals["collected_revenue"] += values["collected_revenue"]
        totals["product_revenue_matched_bills"] += (
            values["matched_product_revenue"]
        )
        totals["recorded_item_profit"] += values["recorded_item_profit"]
        totals["bills_with_valid_final_totals"] += (
            values["valid_bill_total_count"]
        )
    return totals, daily


def _serialise_sales_group(group: dict[str, Any]) -> dict[str, Any]:
    return {
        "category": group["category"],
        "sub_category": group.get("sub_category"),
        "item": group["item"],
        "shade": group["shade"],
        "matched_product_revenue": _money(group["matched_product_revenue"]),
        "recorded_item_profit": _money(group["recorded_item_profit"]),
        "recorded_margin_percent": _percentage(
            group["recorded_item_profit"],
            group["matched_product_revenue"],
        ),
        "quantity_sold": _money(group["quantity_sold"]),
        "bill_count": group["bill_count"],
    }


def get_overview_analytics(
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    workspace, bills, matched_lines, date_quality = _filtered_sales(
        snapshot,
        start_date,
        end_date,
    )
    totals, daily = _totals_for_snapshot(
        snapshot,
        bills,
        matched_lines,
        start_date,
        end_date,
    )
    catalog_index, _ = _catalog_index_for_snapshot(snapshot)
    groups, unmatched_count, invalid_numeric_rows = _groups_for_snapshot(
        snapshot,
        matched_lines,
        catalog_index,
        start_date,
        end_date,
    )

    if not daily:
        daily = {}
        for bill in bills:
            parsed_date = parse_indian_date(sales_record_value(bill, "Date"))
            if parsed_date is None:
                continue
            bucket = daily.setdefault(parsed_date, {
                "bill_count": 0,
                "collected_revenue": ZERO,
                "matched_product_revenue": ZERO,
                "recorded_item_profit": ZERO,
            })
            bucket["bill_count"] += 1
            amount = parse_decimal(sales_record_value(bill, "Final Total"))
            if amount is not None:
                bucket["collected_revenue"] += amount

        for bill, item in matched_lines:
            parsed_date = parse_indian_date(sales_record_value(bill, "Date"))
            if parsed_date is None:
                continue
            bucket = daily.setdefault(parsed_date, {
                "bill_count": 0,
                "collected_revenue": ZERO,
                "matched_product_revenue": ZERO,
                "recorded_item_profit": ZERO,
            })
            total = parse_decimal(sales_record_value(item, "Total"))
            profit = parse_decimal(sales_record_value(item, "Profit"))
            if total is not None:
                bucket["matched_product_revenue"] += total
            if profit is not None:
                bucket["recorded_item_profit"] += profit

    category_totals: dict[str, dict[str, Any]] = {}
    for group in groups.values():
        category = group["category"]
        key = normalise_item(category)
        bucket = category_totals.setdefault(key, {
            "category": category,
            "matched_product_revenue": ZERO,
            "recorded_item_profit": ZERO,
            "quantity_sold": ZERO,
            "bill_keys": set(),
        })
        bucket["matched_product_revenue"] += group["matched_product_revenue"]
        bucket["recorded_item_profit"] += group["recorded_item_profit"]
        bucket["quantity_sold"] += group["quantity_sold"]
        bucket["bill_keys"].update(group["bill_keys"])

    category_breakdown = [
        {
            "category": row["category"],
            "matched_product_revenue": _money(row["matched_product_revenue"]),
            "recorded_item_profit": _money(row["recorded_item_profit"]),
            "quantity_sold": _money(row["quantity_sold"]),
            "bill_count": len(row["bill_keys"]),
        }
        for row in category_totals.values()
    ]
    category_breakdown.sort(
        key=lambda row: (
            -Decimal(row["matched_product_revenue"]),
            row["category"].casefold(),
        )
    )

    top_products = [
        _serialise_sales_group(group)
        for group in groups.values()
    ]
    top_products.sort(
        key=lambda row: (
            -Decimal(row["matched_product_revenue"]),
            row["item"].casefold(),
            row["shade"].casefold(),
        )
    )

    valid_bill_count = totals["bills_with_valid_final_totals"]
    average = (
        (totals["collected_revenue"] / valid_bill_count).quantize(
            Decimal("0.01")
        )
        if valid_bill_count
        else None
    )
    return {
        "status": "completed",
        "date_range": _date_range(start_date, end_date),
        "metrics": {
            "collected_revenue": _money(totals["collected_revenue"]),
            "matched_product_revenue": _money(
                totals["product_revenue_matched_bills"]
            ),
            "recorded_item_profit": _money(
                totals["recorded_item_profit"]
            ),
            "bill_count": len(bills),
            "average_collected_bill_value": (
                _money(average) if average is not None else None
            ),
        },
        "daily_trend": [
            {
                "date": day.isoformat(),
                "bill_count": values["bill_count"],
                "collected_revenue": _money(values["collected_revenue"]),
                "matched_product_revenue": _money(
                    values["matched_product_revenue"]
                ),
                "recorded_item_profit": _money(
                    values["recorded_item_profit"]
                ),
            }
            for day, values in sorted(daily.items())
        ],
        "category_breakdown": category_breakdown,
        "top_products": top_products[:10],
        "data_quality": _data_quality(
            workspace,
            date_quality,
            unmatched_count,
            invalid_numeric_rows,
        ),
    }


def _catalog_category_summary(
    products: list[dict[str, Any]],
    groups: dict[tuple[str, str, str], dict[str, Any]],
) -> list[dict[str, Any]]:
    categories: dict[str, dict[str, Any]] = {}
    for product in products:
        category = (
            str(product.get("category") or "").strip()
            or "Unassigned"
        )
        key = normalise_item(category)
        row = categories.setdefault(key, {
            "category": category,
            "sub_categories": set(),
            "items": set(),
            "variant_count": 0,
            "matched_product_revenue": ZERO,
            "recorded_item_profit": ZERO,
            "quantity_sold": ZERO,
            "bill_keys": set(),
        })
        sub_category = str(product.get("sub_category") or "").strip()
        if sub_category:
            row["sub_categories"].add(normalise_item(sub_category))
        item = str(product.get("item") or "").strip()
        if item:
            row["items"].add(normalise_item(item))
        row["variant_count"] += 1

    for group in groups.values():
        key = normalise_item(group["category"])
        row = categories.setdefault(key, {
            "category": group["category"],
            "sub_categories": set(),
            "items": set(),
            "variant_count": 0,
            "matched_product_revenue": ZERO,
            "recorded_item_profit": ZERO,
            "quantity_sold": ZERO,
            "bill_keys": set(),
        })
        row["matched_product_revenue"] += group["matched_product_revenue"]
        row["recorded_item_profit"] += group["recorded_item_profit"]
        row["quantity_sold"] += group["quantity_sold"]
        row["bill_keys"].update(group["bill_keys"])

    return [
        {
            "category": row["category"],
            "sub_category_count": len(row["sub_categories"]),
            "product_count": len(row["items"]),
            "variant_count": row["variant_count"],
            "matched_product_revenue": _money(
                row["matched_product_revenue"]
            ),
            "recorded_item_profit": _money(row["recorded_item_profit"]),
            "quantity_sold": _money(row["quantity_sold"]),
            "bill_count": len(row["bill_keys"]),
        }
        for row in sorted(
            categories.values(),
            key=lambda category: category["category"].casefold(),
        )
    ]


def get_category_analytics(
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    workspace, _, matched_lines, date_quality = _filtered_sales(
        snapshot,
        start_date,
        end_date,
    )
    catalog_index, _ = _catalog_index_for_snapshot(snapshot)
    groups, unmatched_count, invalid_numeric_rows = _groups_for_snapshot(
        snapshot,
        matched_lines,
        catalog_index,
        start_date,
        end_date,
    )
    categories = _catalog_category_summary(
        snapshot.catalog["products"],
        groups,
    )
    return {
        "status": "completed",
        "date_range": _date_range(start_date, end_date),
        "summary": {
            "category_count": len(categories),
            "product_count": sum(
                row["product_count"] for row in categories
            ),
            "variant_count": sum(
                row["variant_count"] for row in categories
            ),
        },
        "categories": categories,
        "data_quality": _data_quality(
            workspace,
            date_quality,
            unmatched_count,
            invalid_numeric_rows,
        ),
    }


def _product_analytics_row(
    product: dict[str, Any],
    group: dict[str, Any] | None,
) -> dict[str, Any]:
    group = group or {
        "matched_product_revenue": ZERO,
        "recorded_item_profit": ZERO,
        "quantity_sold": ZERO,
        "bill_count": 0,
    }
    return {
        "category": (
            str(product.get("category") or "").strip() or "Unassigned"
        ),
        "sub_category": product.get("sub_category"),
        "item": product["item"],
        "shade": product["shade"],
        "barcode": product.get("barcode"),
        "hook_stock": product.get("hook_stock"),
        "cash_price": product.get("cash_price"),
        "gpay_price": product.get("gpay_price"),
        "matched_product_revenue": _money(
            group["matched_product_revenue"]
        ),
        "recorded_item_profit": _money(group["recorded_item_profit"]),
        "recorded_margin_percent": _percentage(
            group["recorded_item_profit"],
            group["matched_product_revenue"],
        ),
        "quantity_sold": _money(group["quantity_sold"]),
        "bill_count": group["bill_count"],
    }


def get_product_analytics(
    start_date: date | None = None,
    end_date: date | None = None,
    category: str | None = None,
    item: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    workspace, _, matched_lines, date_quality = _filtered_sales(
        snapshot,
        start_date,
        end_date,
    )
    catalog_products = snapshot.catalog["products"]
    catalog_index, _ = _catalog_index_for_snapshot(snapshot)
    groups, unmatched_count, invalid_numeric_rows = _groups_for_snapshot(
        snapshot,
        matched_lines,
        catalog_index,
        start_date,
        end_date,
    )
    groups_by_product = {
        _catalog_key(group["item"], group["shade"]): group
        for group in groups.values()
    }

    categories = sorted({
        str(product.get("category") or "").strip() or "Unassigned"
        for product in catalog_products
    }, key=str.casefold)
    items = sorted({
        str(product.get("item") or "").strip()
        for product in catalog_products
        if not category
        or normalise_item(product.get("category") or "Unassigned")
        == normalise_item(category)
    }, key=str.casefold)
    selected_products = [
        product
        for product in catalog_products
        if (
            not category
            or normalise_item(product.get("category") or "Unassigned")
            == normalise_item(category)
        )
        and (
            not item
            or normalise_item(product.get("item"))
            == normalise_item(item)
        )
    ]
    selected_products.sort(
        key=lambda product: (
            str(product.get("category") or "Unassigned").casefold(),
            str(product.get("item") or "").casefold(),
            str(product.get("shade") or "").casefold(),
        )
    )
    total = len(selected_products)
    page_products = selected_products[offset:offset + limit]
    return {
        "status": "completed",
        "date_range": _date_range(start_date, end_date),
        "total": total,
        "limit": limit,
        "offset": offset,
        "available_categories": categories,
        "available_items": items,
        "products": [
            _product_analytics_row(
                product,
                groups_by_product.get(
                    _catalog_key(product["item"], product["shade"])
                ),
            )
            for product in page_products
        ],
        "data_quality": _data_quality(
            workspace,
            date_quality,
            unmatched_count,
            invalid_numeric_rows,
        ),
    }


def get_profitability_analytics(
    start_date: date | None = None,
    end_date: date | None = None,
    category: str | None = None,
    item: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    workspace, bills, matched_lines, date_quality = _filtered_sales(
        snapshot,
        start_date,
        end_date,
    )
    catalog_index, _ = _catalog_index_for_snapshot(snapshot)
    groups, unmatched_count, invalid_numeric_rows = _groups_for_snapshot(
        snapshot,
        matched_lines,
        catalog_index,
        start_date,
        end_date,
    )
    selected_groups = [
        group for group in groups.values()
        if (
            not category
            or normalise_item(group["category"]) == normalise_item(category)
        )
        and (
            not item
            or normalise_item(group["item"]) == normalise_item(item)
        )
    ]
    selected_groups.sort(
        key=lambda group: (
            group["category"].casefold(),
            group["item"].casefold(),
            group["shade"].casefold(),
        )
    )

    totals = {
        "product_revenue_matched_bills": sum(
            (group["matched_product_revenue"] for group in selected_groups),
            ZERO,
        ),
        "recorded_item_profit": sum(
            (group["recorded_item_profit"] for group in selected_groups),
            ZERO,
        ),
    }
    total = len(selected_groups)
    page_groups = selected_groups[offset:offset + limit]
    return {
        "status": "completed",
        "date_range": _date_range(start_date, end_date),
        "summary": {
            "matched_product_revenue": _money(
                totals["product_revenue_matched_bills"]
            ),
            "recorded_item_profit": _money(
                totals["recorded_item_profit"]
            ),
            "recorded_margin_percent": _percentage(
                totals["recorded_item_profit"],
                totals["product_revenue_matched_bills"],
            ),
            "line_count": sum(
                group["line_count"] for group in selected_groups
            ),
            "profitable_line_count": sum(
                group["profitable_line_count"]
                for group in selected_groups
            ),
            "loss_line_count": sum(
                group["loss_line_count"] for group in selected_groups
            ),
        },
        "total": total,
        "limit": limit,
        "offset": offset,
        "products": [
            _serialise_sales_group(group)
            for group in page_groups
        ],
        "data_quality": _data_quality(
            workspace,
            date_quality,
            unmatched_count,
            invalid_numeric_rows,
        ),
    }


def _matches_filters(
    line: dict[str, Any],
    catalog_index: dict[tuple[str, str], dict[str, Any]],
    category: str | None,
    item: str | None,
) -> bool:
    product = catalog_index.get(_catalog_key(
        sales_record_value(line, "Item"),
        sales_record_value(line, "Shade / Variant"),
    ))
    line_item = str(sales_record_value(line, "Item") or "")
    line_category = (
        str(product.get("category") or "").strip() or "Unassigned"
        if product
        else "Unassigned"
    )
    return (
        (not category or normalise_item(line_category) == normalise_item(category))
        and (not item or normalise_item(line_item) == normalise_item(item))
    )


def get_restocking_data(
    category: str | None = None,
    search: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    products = snapshot.catalog["products"]
    mappings = {
        (
            normalise_item(mapping.get("category")),
            normalise_item(mapping.get("sub_category")),
            normalise_item(mapping.get("article_name")),
            normalise_shade(mapping.get("shade_variants")),
        ): mapping
        for mapping in snapshot.suppliers["article_mappings"]
        if not mapping.get("duplicate")
    }
    query = normalise_item(search or "")
    candidates = []

    for product in products:
        alerts = str(product.get("alerts") or "").strip()
        if not alerts:
            continue
        product_category = (
            str(product.get("category") or "").strip() or "Unassigned"
        )
        if category and normalise_item(product_category) != normalise_item(category):
            continue
        searchable = " ".join(
            str(product.get(field) or "")
            for field in ("item", "shade", "barcode", "alerts")
        )
        if query and query not in normalise_item(searchable):
            continue

        mapping_key = (
            normalise_item(product.get("category")),
            normalise_item(product.get("sub_category")),
            normalise_item(product.get("item")),
            normalise_shade(product.get("shade")),
        )
        mapping = mappings.get(mapping_key)
        candidates.append({
            "category": product_category,
            "sub_category": product.get("sub_category"),
            "item": product["item"],
            "shade": product["shade"],
            "alerts": alerts,
            "hook_stock": product.get("hook_stock"),
            "upind": product.get("upind"),
            "uppack": product.get("uppack"),
            "hook_bhiwandi": product.get("hook_bhiwandi"),
            "supplier": (
                mapping.get("selected_supplier") if mapping else None
            ),
        })

    candidates.sort(
        key=lambda row: (
            row["category"].casefold(),
            row["item"].casefold(),
            row["shade"].casefold(),
        )
    )
    warnings = list(snapshot.catalog.get("data_quality_warnings", []))
    for issue in snapshot.suppliers.get("issues", []):
        if issue.get("type") == "duplicate_supplier_mapping":
            warnings.append(
                "Supplier Article Map contains duplicate mapping rows: "
                + ", ".join(str(row) for row in issue.get("source_rows", []))
            )
        elif issue.get("type") == "supplier_priority_tie":
            warnings.append(
                "Supplier priority tie at mapping row "
                + str(issue.get("source_row"))
            )
        elif issue.get("type") == "missing_supplier_priority":
            warnings.append(
                "Supplier priority is missing at mapping row "
                + str(issue.get("source_row"))
            )

    return {
        "status": "completed",
        "total": len(candidates),
        "limit": limit,
        "offset": offset,
        "items": candidates[offset:offset + limit],
        "data_quality_warnings": warnings,
    }
