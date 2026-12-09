from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal
import json
from pathlib import Path
from typing import Any, Literal

from app.data.cache import get_data_cache
from app.data.parser import (
    normalise_payment_mode,
    parse_decimal,
    parse_indian_date,
)
from app.services.analytics import (
    _data_quality,
    _date_range,
    _groups_for_snapshot,
    _percentage,
    filtered_sales,
)
from app.services.sales import sales_record_value

Grain = Literal["daily", "weekly", "monthly"]
ZERO = Decimal("0")
WEEKDAYS = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)
METRICS = (
    "bill_count",
    "collected_revenue",
    "matched_product_revenue",
    "recorded_item_profit",
    "items_per_bill",
    "average_bill_value",
    "units_sold",
)
def _load_holiday_events() -> list[dict[str, Any]]:
    payload = json.loads(
        (Path(__file__).resolve().parents[1] / "data" / "holidays.json").read_text(
            encoding="utf-8"
        )
    )
    return [
        {
            **event,
            "start": date.fromisoformat(event["start"]),
            "end": date.fromisoformat(event["end"]),
        }
        for event in payload["events"]
        if event["festive_peak"] is True
    ]


HOLIDAY_EVENTS = _load_holiday_events()


def _period_start(day: date, grain: Grain) -> date:
    if grain == "weekly":
        return day - timedelta(days=day.weekday())
    if grain == "monthly":
        return day.replace(day=1)
    return day


def _next_period(period: date, grain: Grain) -> date:
    if grain == "weekly":
        return period + timedelta(days=7)
    if grain == "monthly":
        if period.month == 12:
            return date(period.year + 1, 1, 1)
        return date(period.year, period.month + 1, 1)
    return period + timedelta(days=1)


def _period_end(period: date, grain: Grain) -> date:
    return _next_period(period, grain) - timedelta(days=1)


def _hour(value: Any) -> int | None:
    if isinstance(value, (datetime, time)):
        return value.hour
    raw = str(value or "").strip()
    if not raw:
        return None
    try:
        return time.fromisoformat(raw).hour
    except ValueError:
        for time_format in ("%I:%M %p", "%I:%M:%S %p", "%I %p"):
            try:
                return datetime.strptime(raw, time_format).hour
            except ValueError:
                continue
    return None


def _average(total: Decimal, count: int) -> Decimal:
    if count == 0:
        return ZERO.quantize(Decimal("0.01"))
    return (total / count).quantize(Decimal("0.01"))


def _complete_periods(
    series: list[dict[str, Any]],
    range_start: date | None,
    range_end: date | None,
    grain: Grain,
) -> list[dict[str, Any]]:
    if not series or range_start is None or range_end is None:
        return []
    cutoff = min(range_end, date.today() - timedelta(days=1))
    return [
        row
        for row in series
        if (
            date.fromisoformat(row["period_start"]) >= range_start
            and _period_end(
                date.fromisoformat(row["period_start"]),
                grain,
            ) <= cutoff
        )
    ]


def _period_change(
    complete_periods: list[dict[str, Any]],
) -> dict[str, dict[str, str | None]]:
    changes: dict[str, dict[str, str | None]] = {
        metric: {"change": None, "percent": None}
        for metric in METRICS
    }
    if len(complete_periods) < 2:
        return changes

    previous, current = complete_periods[-2:]
    for metric in METRICS:
        old = Decimal(str(previous[metric]))
        new = Decimal(str(current[metric]))
        difference = new - old
        changes[metric]["change"] = str(difference)
        if old != ZERO:
            changes[metric]["percent"] = str(
                (difference * Decimal("100") / old).quantize(
                    Decimal("0.01")
                )
            )
    return changes


def _shift_year(day: date) -> date:
    try:
        return day.replace(year=day.year - 1)
    except ValueError:
        return day.replace(year=day.year - 1, day=28)


def _range_sums(
    daily_totals: dict[date | None, dict[str, Any]],
    start: date,
    end: date,
) -> dict[str, Any]:
    totals: dict[str, Any] = {
        "bill_count": 0,
        "collected_revenue": ZERO,
        "matched_product_revenue": ZERO,
        "recorded_item_profit": ZERO,
    }
    for day, values in daily_totals.items():
        if day is not None and start <= day <= end:
            for metric in totals:
                totals[metric] += values[metric]
    return totals


def _yoy_series(
    series: list[dict[str, Any]],
    daily_totals: dict[date | None, dict[str, Any]],
    grain: Grain,
    range_start: date | None,
    range_end: date | None,
) -> list[dict[str, Any]]:
    result = []
    for row in series:
        period = date.fromisoformat(row["period_start"])
        period_end = _period_end(period, grain)
        # Compare only the selected slice of each period. A month-to-date
        # request must not be compared with the whole prior-year month.
        selected_start = max(period, range_start) if range_start else period
        selected_end = min(period_end, range_end) if range_end else period_end
        if grain == "weekly":
            previous_start = selected_start - timedelta(days=364)
            previous_end = selected_end - timedelta(days=364)
        else:
            previous_start = _shift_year(selected_start)
            previous_end = _shift_year(selected_end)
        previous = _range_sums(
            daily_totals,
            previous_start,
            previous_end,
        )
        result.append({
            "period_start": row["period_start"],
            "previous_year_period_start": previous_start.isoformat(),
            "bill_count": row["bill_count"],
            "previous_year_bill_count": previous["bill_count"],
            "collected_revenue": row["collected_revenue"],
            "previous_year_collected_revenue": str(
                previous["collected_revenue"]
            ),
            "matched_product_revenue": row["matched_product_revenue"],
            "previous_year_matched_product_revenue": str(
                previous["matched_product_revenue"]
            ),
            "recorded_item_profit": row["recorded_item_profit"],
            "previous_year_recorded_item_profit": str(
                previous["recorded_item_profit"]
            ),
        })
    return result


def _seasonality(
    daily_totals: dict[date | None, dict[str, Any]],
    start_date: date,
    end_date: date,
) -> list[dict[str, Any]]:
    years_by_month: dict[int, dict[int, dict[str, Any]]] = defaultdict(dict)
    for day, values in daily_totals.items():
        if day is None or not start_date <= day <= end_date:
            continue
        year_month = years_by_month[day.month].setdefault(
            day.year,
            {"revenue": ZERO, "bill_count": 0},
        )
        year_month["revenue"] += values["collected_revenue"]
        year_month["bill_count"] += values["bill_count"]
    return [
        {
            "month": month,
            "month_name": date(2000, month, 1).strftime("%B"),
            "average_collected_revenue": str(
                _average(
                    sum(
                        (values["revenue"] for values in years.values()),
                        ZERO,
                    ),
                    len(years),
                )
            ),
            "average_bill_count": str(
                _average(
                    Decimal(sum(
                        values["bill_count"] for values in years.values()
                    )),
                    len(years),
                )
            ),
            "years": len(years),
        }
        for month, years in sorted(years_by_month.items())
    ]


def _festival_summary(
    daily_totals: dict[date | None, dict[str, Any]],
    start_date: date | None,
    end_date: date | None,
) -> list[dict[str, Any]]:
    dated_days = sorted(day for day in daily_totals if day is not None)
    range_start = start_date or (dated_days[0] if dated_days else None)
    range_end = end_date or (dated_days[-1] if dated_days else None)
    if range_start is None or range_end is None:
        return []
    range_totals = _range_sums(daily_totals, range_start, range_end)
    events = []
    for event in HOLIDAY_EVENTS:
        event_start = max(event["start"], range_start)
        event_end = min(event["end"], range_end)
        if event_start > event_end:
            continue
        totals = _range_sums(daily_totals, event_start, event_end)
        events.append({
            "name": event["name"],
            "start": event_start.isoformat(),
            "end": event_end.isoformat(),
            "collected_revenue": str(totals["collected_revenue"]),
            "bill_count": totals["bill_count"],
            "share_percent": _percentage(
                totals["collected_revenue"],
                range_totals["collected_revenue"],
            ),
            "date_confidence": event["date_confidence"],
        })
    return sorted(events, key=lambda event: (event["start"], event["name"]))


def get_trends(
    start_date: date | None = None,
    end_date: date | None = None,
    grain: Grain = "daily",
) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    workspace, bills, matched_lines, date_quality = filtered_sales(
        snapshot,
        start_date,
        end_date,
    )
    analytics_data = snapshot.derived_sales["analytics"]
    daily_totals = analytics_data["daily_totals"]
    dated_days = sorted(day for day in daily_totals if day is not None)
    range_start = start_date or (dated_days[0] if dated_days else None)
    range_end = end_date or (dated_days[-1] if dated_days else None)

    periods: dict[date, dict[str, Any]] = {}
    if range_start is not None and range_end is not None and range_start <= range_end:
        period = _period_start(range_start, grain)
        last_period = _period_start(range_end, grain)
        while period <= last_period:
            periods[period] = {
                "bill_count": 0,
                "collected_revenue": ZERO,
                "matched_product_revenue": ZERO,
                "recorded_item_profit": ZERO,
                "item_units": ZERO,
                "courier_charges": ZERO,
                "gpay_charges": ZERO,
            }
            period = _next_period(period, grain)

    for day, values in daily_totals.items():
        if (
            day is None
            or range_start is None
            or range_end is None
            or not range_start <= day <= range_end
        ):
            continue
        bucket = periods[_period_start(day, grain)]
        bucket["bill_count"] += values["bill_count"]
        for metric in (
            "collected_revenue",
            "matched_product_revenue",
            "recorded_item_profit",
        ):
            bucket[metric] += values[metric]

    for bill, item in matched_lines:
        day = parse_indian_date(sales_record_value(bill, "Date"))
        quantity = parse_decimal(sales_record_value(item, "Qty"))
        if day is None or quantity is None or not range_start or not range_end:
            continue
        if range_start <= day <= range_end:
            periods[_period_start(day, grain)]["item_units"] += quantity

    payment_totals: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"bill_count": 0, "collected_revenue": ZERO}
    )
    heatmap = [[0 for _ in range(24)] for _ in WEEKDAYS]
    weekday_totals = [
        {"weekday": weekday, "bill_count": 0, "collected_revenue": ZERO}
        for weekday in WEEKDAYS
    ]
    courier_charges = ZERO
    gpay_charges = ZERO
    for bill in bills:
        mode = normalise_payment_mode(
            sales_record_value(bill, "Payment Mode")
        )
        if mode:
            payment_totals[mode]["bill_count"] += 1
            total = parse_decimal(sales_record_value(bill, "Final Total"))
            if total is not None:
                payment_totals[mode]["collected_revenue"] += total

        day = parse_indian_date(sales_record_value(bill, "Date"))
        hour = _hour(sales_record_value(bill, "Time"))
        if day is not None and hour is not None:
            heatmap[day.weekday()][hour] += 1
        courier = parse_decimal(sales_record_value(bill, "Courier Charges")) or ZERO
        gpay = parse_decimal(sales_record_value(bill, "GPay Charges")) or ZERO
        courier_charges += courier
        gpay_charges += gpay
        if day is not None:
            weekday_totals[day.weekday()]["bill_count"] += 1
            bill_total = parse_decimal(sales_record_value(bill, "Final Total"))
            if bill_total is not None:
                weekday_totals[day.weekday()]["collected_revenue"] += bill_total
            if range_start <= day <= range_end:
                bucket = periods[_period_start(day, grain)]
                bucket["courier_charges"] += courier
                bucket["gpay_charges"] += gpay

    series = []
    for period, values in sorted(periods.items()):
        bill_count = values["bill_count"]
        series.append({
            "period_start": period.isoformat(),
            "bill_count": bill_count,
            "collected_revenue": str(values["collected_revenue"]),
            "matched_product_revenue": str(
                values["matched_product_revenue"]
            ),
            "recorded_item_profit": str(values["recorded_item_profit"]),
            "units_sold": str(values["item_units"]),
            "items_per_bill": str(_average(values["item_units"], bill_count)),
            "courier_charges": str(values["courier_charges"]),
            "gpay_charges": str(values["gpay_charges"]),
            "profit_per_bill": str(
                _average(values["recorded_item_profit"], bill_count)
            ),
            "gross_margin_percent": (
                str(
                    (
                        values["recorded_item_profit"]
                        * Decimal("100")
                        / values["matched_product_revenue"]
                    ).quantize(Decimal("0.01"))
                )
                if values["matched_product_revenue"]
                else None
            ),
            "average_bill_value": str(
                _average(values["collected_revenue"], bill_count)
            ),
        })

    collected_revenue = sum(
        (
            parse_decimal(sales_record_value(bill, "Final Total")) or ZERO
            for bill in bills
        ),
        ZERO,
    )
    matched_product_revenue = sum(
        (
            parse_decimal(sales_record_value(item, "Total")) or ZERO
            for _, item in matched_lines
        ),
        ZERO,
    )
    recorded_item_profit = sum(
        (
            parse_decimal(sales_record_value(item, "Profit")) or ZERO
            for _, item in matched_lines
        ),
        ZERO,
    )

    complete_periods = _complete_periods(
        series,
        range_start,
        range_end,
        grain,
    )
    _, unmatched_count, invalid_numeric_rows = _groups_for_snapshot(
        snapshot,
        start_date,
        end_date,
    )
    result = {
        "status": "completed",
        "grain": grain,
        "date_range": _date_range(start_date, end_date),
        "series": series,
        "latest_complete_period": (
            complete_periods[-1]["period_start"]
            if complete_periods
            else None
        ),
        "period_change": _period_change(complete_periods),
        "yoy_series": _yoy_series(
            series, daily_totals, grain, range_start, range_end,
        ),
        "weekday_totals": [
            {
                **row,
                "collected_revenue": str(row["collected_revenue"]),
            }
            for row in weekday_totals
        ],
        "courier_charges": str(courier_charges),
        "gpay_charges": str(gpay_charges),
        "profit_per_bill": str(
            _average(recorded_item_profit, len(bills))
        ),
        "gross_margin_percent": (
            str(
                (recorded_item_profit * Decimal("100")
                 / matched_product_revenue).quantize(Decimal("0.01"))
            )
            if matched_product_revenue
            else None
        ),
        "festivals": _festival_summary(daily_totals, start_date, end_date),
        "daily_revenue_series": [
            {"period_start": day.isoformat(), "collected_revenue": str(values["collected_revenue"])}
            for day, values in sorted(daily_totals.items(), key=lambda row: row[0] or date.min)
            if day is not None and range_start <= day <= range_end
        ],
        "payment_mix": [
            {
                "payment_mode": mode,
                "bill_count": values["bill_count"],
                "collected_revenue": str(values["collected_revenue"]),
            }
            for mode, values in sorted(
                payment_totals.items(),
                key=lambda entry: entry[0].casefold(),
            )
        ],
        "weekday_hour_heatmap": [
            {"weekday": weekday, "hours": heatmap[index]}
            for index, weekday in enumerate(WEEKDAYS)
        ],
        "data_quality": _data_quality(
            workspace,
            date_quality,
            unmatched_count,
            invalid_numeric_rows,
        ),
    }
    if (
        range_start is not None
        and range_end is not None
        and (range_end - range_start).days > 365
    ):
        result["seasonality"] = _seasonality(
            daily_totals,
            range_start,
            range_end,
        )
    return result