"""Targets and alert rules shared by the dashboard and scheduled summary."""
from datetime import date
from decimal import Decimal
from typing import Any

from app.services.analytics import get_overview_analytics
from app.services.products import inventory_metrics, product_rollup
from app.services.settings import OperationsSettings, get_settings


def _decimal(value: Any) -> Decimal:
    return Decimal(str(value))


def _percent(value: Decimal, target: Decimal) -> float | None:
    if target == 0:
        return None
    return float((value * 100 / target).quantize(Decimal("0.01")))


def target_progress(
    overview: dict[str, Any], settings: OperationsSettings,
) -> list[dict[str, Any]]:
    metrics = overview["metrics"]
    revenue = _decimal(metrics["collected_revenue"])
    profit = _decimal(metrics["recorded_item_profit"])
    product_revenue = _decimal(metrics["matched_product_revenue"])
    margin = (
        (profit * 100 / product_revenue).quantize(Decimal("0.01"))
        if product_revenue else None
    )
    rows = [
        ("revenue", "Collected revenue", revenue, _decimal(settings.revenue_target), True),
        ("profit", "Recorded item profit", profit, _decimal(settings.profit_target), True),
        (
            "margin", "Recorded gross margin", margin,
            _decimal(settings.margin_target_percent), True,
        ),
    ]
    result = []
    for key, label, actual, target, higher_is_better in rows:
        percent = _percent(actual, target) if actual is not None else None
        if target == 0:
            status = "no_target"
        elif actual is None:
            status = "unavailable"
        else:
            met_target = actual >= target if higher_is_better else actual <= target
            status = "on_track" if met_target else "at_risk"
        result.append({
            "key": key,
            "label": label,
            "actual": float(actual) if actual is not None else None,
            "target": float(target),
            "unit": "percent" if key == "margin" else "currency",
            "progress_percent": percent,
            "status": status,
            "higher_is_better": higher_is_better,
        })
    return result


def build_alerts(
    start_date: date | None,
    end_date: date | None,
    settings: OperationsSettings,
) -> dict[str, Any]:
    margins = product_rollup(start_date, end_date, "shade")
    inventory = inventory_metrics(start_date, end_date)
    alerts: list[dict[str, Any]] = []
    margin_without_revenue = 0
    for row in margins["rows"]:
        revenue = _decimal(row["matched_product_revenue"])
        margin = row["recorded_margin_percent"]
        if revenue <= 0 or margin is None:
            margin_without_revenue += 1
            continue
        actual = _decimal(margin)
        target = _decimal(settings.margin_target_percent)
        if actual < target:
            alerts.append({
                "id": f"margin:{row['category']}:{row['item']}:{row['shade'] or ''}",
                "type": "margin",
                "severity": "high" if actual < 0 else "medium",
                "category": row["category"],
                "item": row["item"],
                "shade": row["shade"],
                "actual": float(actual),
                "threshold": float(target),
                "unit": "percent",
                "message": (
                    f"{row['item']} {row['shade'] or ''}".strip()
                    + f" has a {actual}% margin, below the {target}% target."
                ),
            })

    for row in inventory["risk_rows"]:
        cover = _decimal(row["days_of_stock"])
        target = _decimal(settings.stock_cover_days)
        if cover > target:
            continue
        alerts.append({
            "id": f"stock:{row['category']}:{row['item']}:{row['shade']}",
            "type": "stock_out",
            "severity": "high" if cover <= 0 else "medium",
            "category": row["category"],
            "item": row["item"],
            "shade": row["shade"],
            "stock_units": row["stock_units"],
            "units_per_day": row["units_per_day"],
            "actual": float(cover),
            "threshold": float(target),
            "unit": "days",
            "message": (
                f"{row['item']} {row['shade'] or ''}".strip()
                + f" has {cover} days of stock cover (target: at least {target})."
            ),
        })

    alerts.sort(key=lambda row: (
        0 if row["severity"] == "high" else 1,
        0 if row["type"] == "stock_out" else 1,
        float(row["actual"]),
        row["item"].casefold(),
        row["shade"].casefold(),
    ))
    return {
        "rules": {
            "margin_below_percent": settings.margin_target_percent,
            "stock_cover_at_or_below_days": settings.stock_cover_days,
        },
        "summary": {
            "total": len(alerts),
            "margin": sum(row["type"] == "margin" for row in alerts),
            "stock_out": sum(row["type"] == "stock_out" for row in alerts),
            "high_severity": sum(row["severity"] == "high" for row in alerts),
        },
        "exclusions": {
            "margin_without_revenue": margin_without_revenue,
            "stock_unassessable_records": inventory["summary"]["unassessable_records"],
            "stock_unknown_records": inventory["summary"]["unknown_stock_records"],
        },
        "alerts": alerts,
    }


def build_operations_status(
    start_date: date | None = None,
    end_date: date | None = None,
    settings: OperationsSettings | None = None,
) -> dict[str, Any]:
    if settings is None:
        settings, storage = get_settings()
    else:
        storage = None
    overview = get_overview_analytics(start_date, end_date)
    return {
        "status": "completed",
        "date_range": overview["date_range"],
        "metrics": overview["metrics"],
        "settings": settings.model_dump(),
        "settings_storage": storage,
        "targets": target_progress(overview, settings),
        "alerts": build_alerts(start_date, end_date, settings),
    }
