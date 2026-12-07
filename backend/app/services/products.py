from datetime import date
from decimal import Decimal
from statistics import median
from typing import Any, Literal

from app.data.cache import get_data_cache
from app.data.parser import parse_indian_date
from app.services.analytics import (
    _catalog_key,
    _data_quality,
    _date_matches,
    _date_range,
    _groups_for_snapshot,
    _money,
    _percentage,
    _serialise_sales_group,
    filtered_sales,
)
from app.services.sales import sales_record_value
from app.services.trends import _period_start

Metric = Literal["revenue", "profit", "units"]
Level = Literal["category", "product"]
Grain = Literal["daily", "weekly", "monthly"]

METRIC_FIELD = {
    "revenue": "matched_product_revenue",
    "profit": "recorded_item_profit",
    "units": "quantity_sold",
}
PERCENT = Decimal("100")
TWO_PLACES = Decimal("0.01")


def _groups(start: date | None, end: date | None):
    snapshot = get_data_cache().get()
    workspace, _, _, date_quality = filtered_sales(snapshot, start, end)
    groups, unmatched, invalid = _groups_for_snapshot(snapshot, start, end)
    quality = _data_quality(workspace, date_quality, unmatched, invalid)
    return snapshot, list(groups.values()), quality

def _rollup(groups: list[dict[str, Any]], level: Level) -> list[dict[str, Any]]:
    """Sum product groups into categories or keep them as products."""
    if level == "product":
        return groups
    totals: dict[str, dict[str, Any]] = {}
    for group in groups:
        row = totals.setdefault(group["category"], {
            "category": group["category"],
            "matched_product_revenue": Decimal("0"),
            "recorded_item_profit": Decimal("0"),
            "quantity_sold": Decimal("0"),
        })
        for field in METRIC_FIELD.values():
            row[field] += group[field]
    return list(totals.values())


def top_products(start, end, metric: Metric, limit: int) -> dict[str, Any]:
    _, groups, quality = _groups(start, end)
    field = METRIC_FIELD[metric]
    ranked = sorted(groups, key=lambda g: g[field], reverse=True)
    rows = [_serialise_sales_group(g) for g in ranked]
    return {
        "status": "completed",
        "date_range": _date_range(start, end),
        "metric": metric,
        "top": rows[:limit],
        "bottom": list(reversed(rows[-limit:])) if rows else [],
        "data_quality": quality,
    }


def category_share(start, end) -> dict[str, Any]:
    _, groups, quality = _groups(start, end)
    categories = _rollup(groups, "category")
    total = sum((c["matched_product_revenue"] for c in categories), Decimal("0"))
    rows = [
        {
            "category": c["category"],
            "matched_product_revenue": _money(c["matched_product_revenue"]),
            "share_percent": str(
                (c["matched_product_revenue"] * PERCENT / total).quantize(TWO_PLACES)
            ) if total else None,
        }
        for c in sorted(categories, key=lambda c: c["matched_product_revenue"], reverse=True)
    ]
    return {
        "status": "completed",
        "date_range": _date_range(start, end),
        "total_revenue": _money(total),
        "categories": rows,
        "data_quality": quality,
    }


def category_share_over_time(start, end, grain: Grain) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    workspace, _, _, date_quality = filtered_sales(snapshot, start, end)
    daily = snapshot.derived_sales["analytics"]["product_groups_by_date"]
    buckets: dict[date, dict[str, Decimal]] = {}
    for day, payload in daily.items():
        if day is None or not _date_matches(day, start, end):
            continue
        period = _period_start(day, grain)
        bucket = buckets.setdefault(period, {})
        for group in payload["groups"].values():
            bucket[group["category"]] = (
                bucket.get(group["category"], Decimal("0"))
                + group["matched_product_revenue"]
            )
    series = []
    for period in sorted(buckets):
        values = buckets[period]
        total = sum(values.values(), Decimal("0"))
        series.append({
            "period_start": period.isoformat(),
            "shares": {
                name: str((value * PERCENT / total).quantize(TWO_PLACES)) if total else None
                for name, value in sorted(values.items())
            },
        })
    return {
        "status": "completed",
        "date_range": _date_range(start, end),
        "grain": grain,
        "series": series,
        "data_quality": _data_quality(workspace, date_quality, 0, {}),
    }

def margin_by_group(start, end, level: Level) -> dict[str, Any]:
    _, groups, quality = _groups(start, end)
    rows = []
    for g in _rollup(groups, level):
        rows.append({
            "name": g.get("category") if level == "category" else g["item"],
            "shade": g.get("shade") if level == "product" else None,
            "matched_product_revenue": _money(g["matched_product_revenue"]),
            "recorded_item_profit": _money(g["recorded_item_profit"]),
            "margin_percent": _percentage(
                g["recorded_item_profit"], g["matched_product_revenue"]
            ),
        })
    rows.sort(key=lambda r: Decimal(r["margin_percent"] or "-1"), reverse=True)
    return {
        "status": "completed",
        "date_range": _date_range(start, end),
        "level": level,
        "rows": rows,
        "data_quality": quality,
    }


def margin_vs_volume(start, end) -> dict[str, Any]:
    _, groups, quality = _groups(start, end)
    rows = [
        {
            "item": g["item"],
            "shade": g["shade"],
            "quantity_sold": _money(g["quantity_sold"]),
            "margin_percent": _percentage(
                g["recorded_item_profit"], g["matched_product_revenue"]
            ),
        }
        for g in groups
    ]
    scored = [r for r in rows if r["margin_percent"] is not None]
    return {
        "status": "completed",
        "date_range": _date_range(start, end),
        "median_units": str(median(Decimal(r["quantity_sold"]) for r in rows)) if rows else None,
        "median_margin_percent": (
            str(median(Decimal(r["margin_percent"]) for r in scored)) if scored else None
        ),
        "products": rows,
        "data_quality": quality,
    }


def pareto(start, end) -> dict[str, Any]:
    _, groups, quality = _groups(start, end)
    ranked = sorted(groups, key=lambda g: g["matched_product_revenue"], reverse=True)
    total = sum((g["matched_product_revenue"] for g in ranked), Decimal("0"))
    running = Decimal("0")
    rows = []
    for g in ranked:
        running += g["matched_product_revenue"]
        rows.append({
            "item": g["item"],
            "shade": g["shade"],
            "matched_product_revenue": _money(g["matched_product_revenue"]),
            "cumulative_percent": (
                str((running * PERCENT / total).quantize(TWO_PLACES)) if total else None
            ),
        })
    return {
        "status": "completed",
        "date_range": _date_range(start, end),
        "products": rows,
        "data_quality": quality,
    }


def _range_days(start: date | None, end: date | None, snapshot) -> int:
    if start and end:
        return (end - start).days + 1
    days = list(snapshot.derived_sales["analytics"]["bills_by_date"].keys())
    known = [d for d in days if d is not None]
    return (max(known) - min(known)).days + 1 if known else 0


def velocity(start, end) -> dict[str, Any]:
    snapshot, groups, quality = _groups(start, end)
    days = _range_days(start, end, snapshot)
    rows = [
        {
            "item": g["item"],
            "shade": g["shade"],
            "units_per_day": (
                str((g["quantity_sold"] / days).quantize(TWO_PLACES)) if days else None
            ),
        }
        for g in groups
    ]
    return {
        "status": "completed",
        "date_range": _date_range(start, end),
        "days": days,
        "products": rows,
        "data_quality": quality,
    }


def dead_stock(window_days: int, today: date | None = None) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    today = today or date.today()
    workspace, _, lines, date_quality = filtered_sales(snapshot, None, None)
    last_sale: dict[tuple[str, str], date] = {}
    for bill, item in lines:
        sold_on = parse_indian_date(sales_record_value(bill, "Date"))
        if sold_on is None:
            continue
        key = _catalog_key(sales_record_value(item, "Item"), sales_record_value(item, "Shade / Variant"))
        if key not in last_sale or sold_on > last_sale[key]:
            last_sale[key] = sold_on

    rows = []
    for product in snapshot.valued_catalog["products"]:
        on_hand = product.get("total_stock_units")
        if not on_hand:
            continue
        key = _catalog_key(product["item"], product["shade"])
        sold_on = last_sale.get(key)
        if sold_on is not None and (today - sold_on).days < window_days:
            continue
        rows.append({
            "item": product["item"],
            "shade": product["shade"],
            "total_stock_units": on_hand,
            "stock_value_at_cost": product.get("stock_value_at_cost"),
            "last_sale_date": sold_on.isoformat() if sold_on else None,
        })
    return {
        "status": "completed",
        "window_days": window_days,
        "products": rows,
        "data_quality": _data_quality(workspace, date_quality, 0, {}),
    }

