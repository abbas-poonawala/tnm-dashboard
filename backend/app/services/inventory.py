"""Inventory risk and valuation metrics derived from a loaded snapshot."""
from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Any

from app.services.analytics import (
    _data_quality,
    _date_range,
    _groups_for_snapshot,
    filtered_sales,
)

ZERO = Decimal("0")
PERCENT = Decimal("100")
TWO_PLACES = Decimal("0.01")
RISK_RANK = {"stocked_out": 0, "high": 1, "medium": 2, "low": 3, "healthy": 4}
VALUE_FIELDS = {
    "stock_value_at_cost": "cost_value",
    "stock_value_at_cash_retail": "cash_retail_value",
    "stock_value_at_gpay_retail": "gpay_retail_value",
}


def _decimal(value: Any) -> Decimal | None:
    if value is None or value == "":
        return None
    return Decimal(str(value))


def _number(value: Decimal) -> int | float:
    return int(value) if value == value.to_integral_value() else float(value)


def _money(value: Decimal) -> str:
    return str(value)


def _percent(numerator: Decimal, denominator: Decimal) -> str | None:
    if denominator == ZERO:
        return None
    return str((numerator * PERCENT / denominator).quantize(TWO_PLACES))


def _days(start: date | None, end: date | None, snapshot: Any) -> int:
    if start and end:
        return (end - start).days + 1
    known = [
        day for day in snapshot.derived_sales["analytics"]["bills_by_date"]
        if day is not None
    ]
    return (max(known) - min(known)).days + 1 if known else 0


def _category_key(value: Any) -> str:
    return " ".join(str(value or "").split()).casefold() or "unassigned"


def _product_key(category: Any, item: Any, shade: Any) -> tuple[str, str, str]:
    return (
        _category_key(category),
        " ".join(str(item or "").split()).casefold(),
        " ".join(str(shade or "").split()).casefold(),
    )


def _new_category() -> dict[str, Any]:
    return {
        "stock_units": ZERO,
        "stock_records": 0,
        "unknown_stock_records": 0,
        "units_sold": ZERO,
        "cost_value": ZERO,
        "cash_retail_value": ZERO,
        "gpay_retail_value": ZERO,
        "cost_missing": 0,
        "cash_retail_missing": 0,
        "gpay_retail_missing": 0,
    }


def _new_product() -> dict[str, Any]:
    return {"stock_units": ZERO, "unknown_stock": False}


def compute_inventory_metrics(
    snapshot: Any,
    start_date: date | None,
    end_date: date | None,
) -> dict[str, Any]:
    workspace, _, _, date_quality = filtered_sales(snapshot, start_date, end_date)
    groups, unmatched, invalid = _groups_for_snapshot(snapshot, start_date, end_date)
    quality = _data_quality(workspace, date_quality, unmatched, invalid)
    days = _days(start_date, end_date, snapshot)
    catalogue = snapshot.valued_catalog.get("products") or snapshot.catalog["products"]

    categories: dict[str, dict[str, Any]] = {}
    products: dict[tuple[str, str, str], dict[str, Any]] = {}
    for product in catalogue:
        category_name = str(product.get("category") or "").strip() or "Unassigned"
        category = categories.setdefault(_category_key(category_name), {
            **_new_category(), "category": category_name,
        })
        category["stock_records"] += 1
        stock = _decimal(product.get("total_stock_units"))
        if stock is None:
            category["unknown_stock_records"] += 1
        else:
            category["stock_units"] += stock
        for source, target in VALUE_FIELDS.items():
            value = _decimal(product.get(source))
            if value is None:
                category[f"{target.removesuffix('_value')}_missing"] += 1
            else:
                category[target] += value

        key = _product_key(category_name, product.get("item"), product.get("shade"))
        aggregate = products.setdefault(key, {
            **_new_product(),
            "category": category_name,
            "item": str(product.get("item") or "").strip() or "Unspecified item",
            "shade": str(product.get("shade") or "").strip(),
        })
        if stock is None:
            aggregate["unknown_stock"] = True
        else:
            aggregate["stock_units"] += stock

    sales_by_product: dict[tuple[str, str, str], Decimal] = defaultdict(lambda: ZERO)
    sales_only_by_category: dict[str, set[tuple[str, str, str]]] = defaultdict(set)
    for group in groups.values():
        category_name = str(group.get("category") or "").strip() or "Unassigned"
        category = categories.setdefault(_category_key(category_name), {
            **_new_category(), "category": category_name,
        })
        units = Decimal(group["quantity_sold"])
        category["units_sold"] += units
        product_key = _product_key(category_name, group["item"], group["shade"])
        sales_by_product[product_key] += units
        if product_key not in products:
            sales_only_by_category[_category_key(category_name)].add(product_key)
    for category_key, product_keys in sales_only_by_category.items():
        categories[category_key]["unknown_stock_records"] += len(product_keys)

    category_rows = []
    for category in categories.values():
        stock = category["stock_units"]
        units = category["units_sold"]
        units_per_day = units / days if days else None
        unknown_stock = category["unknown_stock_records"] > 0
        category_rows.append({
            "category": category["category"],
            "stock_units": _number(stock),
            "unknown_stock_records": category["unknown_stock_records"],
            "stock_value_at_cost": None if not category["stock_records"] or category["cost_missing"] else _money(category["cost_value"]),
            "stock_value_at_cash_retail": None if not category["stock_records"] or category["cash_retail_missing"] else _money(category["cash_retail_value"]),
            "stock_value_at_gpay_retail": None if not category["stock_records"] or category["gpay_retail_missing"] else _money(category["gpay_retail_value"]),
            "units_sold": _money(units),
            "units_per_day": str(units_per_day.quantize(TWO_PLACES)) if units_per_day is not None else None,
            "days_of_stock": (
                str((stock / units_per_day).quantize(TWO_PLACES))
                if units_per_day and not unknown_stock else None
            ),
            "sell_through_percent": _percent(units, units + stock) if not unknown_stock else None,
        })
    category_rows.sort(key=lambda row: (-row["stock_units"], row["category"].casefold()))

    risk_rows = []
    unassessable_records = 0
    for key, product in products.items():
        units = sales_by_product.get(key, ZERO)
        if product["unknown_stock"] or units <= ZERO or not days:
            unassessable_records += 1
            continue
        units_per_day = units / days
        stock = product["stock_units"]
        days_left = stock / units_per_day
        risk = (
            "stocked_out" if stock <= ZERO
            else "high" if days_left < 7
            else "medium" if days_left < 14
            else "low" if days_left < 30
            else "healthy"
        )
        risk_rows.append({
            "category": product["category"],
            "item": product["item"],
            "shade": product["shade"],
            "stock_units": _number(stock),
            "units_sold": _money(units),
            "units_per_day": str(units_per_day.quantize(TWO_PLACES)),
            "days_of_stock": str(days_left.quantize(TWO_PLACES)),
            "risk": risk,
        })
    risk_rows.sort(key=lambda row: (
        RISK_RANK[row["risk"]], Decimal(row["days_of_stock"]),
        -Decimal(row["units_sold"]), row["item"].casefold(), row["shade"].casefold(),
    ))

    total_stock = sum((Decimal(str(row["stock_units"])) for row in category_rows), ZERO)
    total_units = sum((Decimal(row["units_sold"]) for row in category_rows), ZERO)
    unknown_stock = sum(row["unknown_stock_records"] for row in category_rows)
    return {
        "status": "completed",
        "date_range": _date_range(start_date, end_date),
        "days": days,
        "summary": {
            "known_stock_units": _number(total_stock),
            "unknown_stock_records": unknown_stock,
            "unassessable_records": unassessable_records,
            "units_sold": _money(total_units),
            "stock_turnover": (
                str((total_units / total_stock).quantize(TWO_PLACES))
                if total_stock > ZERO and not unknown_stock else None
            ),
            "at_risk_records": sum(row["risk"] != "healthy" for row in risk_rows),
        },
        "categories": category_rows,
        "risk_rows": risk_rows,
        "data_quality": quality,
    }
