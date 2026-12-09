"""Customer segmentation, cohort, lapsed, and concentration analytics."""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from math import ceil
from typing import Any, Iterable

from app.data.cache import get_data_cache
from app.data.parser import (
    normalise_header,
    parse_decimal,
    parse_indian_date,
    parse_sheet_datetime,
)
from app.services.sales import sales_record_value

ZERO = Decimal("0")
PERCENT = Decimal("100")
TWO_PLACES = Decimal("0.01")
MAX_COHORT_OFFSET = 12


@dataclass(frozen=True)
class CustomerProfile:
    key: str
    customer_id: str
    customer_name: str | None
    phone1: str | None
    first_visit: date | None
    last_visit: date | None


@dataclass(frozen=True)
class CustomerTransaction:
    customer_key: str
    bill_no: str
    day: date
    total: Decimal | None


@dataclass
class CustomerDataset:
    profiles: dict[str, CustomerProfile]
    transactions: list[CustomerTransaction]
    known_dates: list[date]
    quality: dict[str, int]


def _display(value: Any) -> str | None:
    text = str(value or "").strip()
    return text or None


def _parse_date(value: Any) -> date | None:
    parsed = parse_indian_date(value)
    if parsed is not None:
        return parsed
    timestamp = parse_sheet_datetime(value)
    return timestamp.date() if timestamp is not None else None


def _prepare(snapshot: Any) -> CustomerDataset:
    records = snapshot.sales["records"]["Customers"]
    rows_by_key: dict[str, list[dict[str, Any]]] = defaultdict(list)
    missing_ids = 0
    for record in records:
        key = normalise_header(sales_record_value(record, "Customer ID"))
        if key:
            rows_by_key[key].append(record)
        else:
            missing_ids += 1

    duplicate_keys = {key for key, rows in rows_by_key.items() if len(rows) > 1}
    profiles: dict[str, CustomerProfile] = {}
    known_dates: list[date] = []
    for key, rows in rows_by_key.items():
        if key in duplicate_keys:
            continue
        record = rows[0]
        first_visit = _parse_date(sales_record_value(record, "First Visit"))
        last_visit = _parse_date(sales_record_value(record, "Last Visit"))
        if first_visit:
            known_dates.append(first_visit)
        if last_visit:
            known_dates.append(last_visit)
        profiles[key] = CustomerProfile(
            key=key,
            customer_id=str(sales_record_value(record, "Customer ID")).strip(),
            customer_name=_display(sales_record_value(record, "Customer Name")),
            phone1=_display(sales_record_value(record, "Phone1")),
            first_visit=first_visit,
            last_visit=last_visit,
        )

    quality = {
        "customer_records": len(records),
        "unique_customers": len(profiles),
        "duplicate_customer_ids": len(duplicate_keys),
        "duplicate_customer_records": sum(len(rows_by_key[key]) - 1 for key in duplicate_keys),
        "missing_customer_ids": missing_ids,
        "transactions_missing_customer_id": 0,
        "transactions_unknown_customer_id": 0,
        "transactions_duplicate_customer_id": 0,
        "transactions_invalid_date": 0,
        "transactions_missing_bill_number": 0,
        "transactions_duplicate_bill_number": 0,
        "transactions_invalid_total": 0,
    }
    raw_transactions = snapshot.derived_sales.get("transactions")
    if raw_transactions is None:
        raw_transactions = [
            transaction
            for transactions in snapshot.derived_sales.get("customer_transactions", {}).values()
            for transaction in transactions
        ]

    transactions: list[CustomerTransaction] = []
    for raw in raw_transactions:
        customer_id = _display(raw.get("customer_id"))
        if not customer_id:
            quality["transactions_missing_customer_id"] += 1
            continue
        key = normalise_header(customer_id)
        if key not in profiles:
            quality["transactions_duplicate_customer_id" if key in duplicate_keys else "transactions_unknown_customer_id"] += 1
            continue
        day = _parse_date(raw.get("date"))
        if day is None:
            quality["transactions_invalid_date"] += 1
            continue
        known_dates.append(day)
        bill_no = _display(raw.get("bill_no"))
        if not bill_no:
            quality["transactions_missing_bill_number"] += 1
            continue
        if raw.get("duplicate_bill_number"):
            quality["transactions_duplicate_bill_number"] += 1
            continue
        total = parse_decimal(raw.get("final_total"))
        if total is None:
            quality["transactions_invalid_total"] += 1
        transactions.append(CustomerTransaction(key, bill_no, day, total))

    return CustomerDataset(profiles, transactions, known_dates, quality)


def _resolve_range(
    start_date: date | None,
    end_date: date | None,
    dataset: CustomerDataset,
) -> tuple[date | None, date | None]:
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must be on or before end_date.")
    known_start = min(dataset.known_dates) if dataset.known_dates else None
    known_end = max(dataset.known_dates) if dataset.known_dates else None
    range_start = start_date or known_start
    range_end = end_date or known_end
    if range_start and range_end and range_start > range_end:
        if start_date:
            range_end = start_date
        elif end_date:
            range_start = end_date
    return range_start, range_end


def _money(value: Decimal) -> str:
    return str(value)


def _percent(numerator: int | Decimal, denominator: int | Decimal) -> str | None:
    if not denominator:
        return None
    return str((Decimal(numerator) * PERCENT / Decimal(denominator)).quantize(TWO_PLACES))


def _date_range(start: date | None, end: date | None) -> dict[str, str | None]:
    return {"start_date": start.isoformat() if start else None, "end_date": end.isoformat() if end else None}


def _month_start(day: date) -> date:
    return day.replace(day=1)


def _add_months(day: date, months: int) -> date:
    month_index = day.year * 12 + day.month - 1 + months
    return date(month_index // 12, month_index % 12 + 1, 1)


def _month_diff(start: date, end: date) -> int:
    return (end.year - start.year) * 12 + end.month - start.month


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
        current = _month_start(start)
        while current <= end:
            yield current
            current = _add_months(current, 1)


def _period_end(start: date, end: date, grain: str) -> date:
    if grain == "daily":
        return start
    if grain == "weekly":
        return min(end, start + timedelta(days=6))
    return min(end, _add_months(start, 1) - timedelta(days=1))


def _customer_history(
    dataset: CustomerDataset,
    as_of: date | None,
) -> dict[str, list[CustomerTransaction]]:
    history: dict[str, list[CustomerTransaction]] = defaultdict(list)
    for transaction in dataset.transactions:
        if as_of is None or transaction.day <= as_of:
            history[transaction.customer_key].append(transaction)
    return history


def _first_visit(profile: CustomerProfile, history: list[CustomerTransaction], as_of: date | None) -> date | None:
    if profile.first_visit and (as_of is None or profile.first_visit <= as_of):
        return profile.first_visit
    dated = [transaction.day for transaction in history if as_of is None or transaction.day <= as_of]
    return min(dated) if dated else None


def _frequency_histogram(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    bands = [
        ("1 bill", 1, 1),
        ("2 bills", 2, 2),
        ("3–4 bills", 3, 4),
        ("5–9 bills", 5, 9),
        ("10+ bills", 10, None),
    ]
    return [
        {
            "label": label,
            "min": minimum,
            "max": maximum,
            "customers": sum(minimum <= row["frequency"] <= (maximum if maximum is not None else row["frequency"]) for row in rows),
        }
        for label, minimum, maximum in bands
    ]


def _clv_histogram(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    bands = [
        ("Under ₹1,000", ZERO, Decimal("1000")),
        ("₹1,000–4,999", Decimal("1000"), Decimal("5000")),
        ("₹5,000–9,999", Decimal("5000"), Decimal("10000")),
        ("₹10,000–24,999", Decimal("10000"), Decimal("25000")),
        ("₹25,000+", Decimal("25000"), None),
    ]
    return [
        {
            "label": label,
            "min": str(minimum),
            "max": str(maximum) if maximum is not None else None,
            "customers": sum(minimum <= row["clv"] and (maximum is None or row["clv"] < maximum) for row in rows),
        }
        for label, minimum, maximum in bands
    ]


def _monetary_scores(rows: list[dict[str, Any]]) -> dict[str, int]:
    values = sorted(row["monetary"] for row in rows)
    if not values:
        return {}
    cutoffs = [values[max(0, ceil(len(values) * percentile / 100) - 1)] for percentile in (20, 40, 60, 80)]
    return {
        row["customer_id"]: 1 + sum(row["monetary"] >= cutoff for cutoff in cutoffs)
        for row in rows
    }


def _rfm_segment(recency_score: int, frequency_score: int, monetary_score: int) -> str:
    if recency_score >= 4 and frequency_score >= 4 and monetary_score >= 4:
        return "Champions"
    if frequency_score >= 4 and monetary_score >= 3:
        return "Loyal"
    if recency_score >= 3 and frequency_score >= 2 and monetary_score >= 3:
        return "Potential loyal"
    if frequency_score == 1 and recency_score >= 3:
        return "New"
    if recency_score <= 2 and frequency_score >= 3:
        return "At risk"
    return "Lapsed"


def get_customer_segments(start_date: date | None, end_date: date | None) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    dataset = _prepare(snapshot)
    range_start, range_end = _resolve_range(start_date, end_date, dataset)
    if range_start is None or range_end is None:
        return {
            "status": "completed",
            "date_range": _date_range(range_start, range_end),
            "grain": "daily",
            "summary": {
                "active_customers": 0,
                "new_customers": 0,
                "returning_customers": 0,
                "unclassified_customers": 0,
                "repeat_customers": 0,
                "repeat_rate_percent": None,
                "average_frequency": None,
                "average_clv": None,
            },
            "activity": [],
            "frequency_histogram": _frequency_histogram([]),
            "clv_histogram": _clv_histogram([]),
            "rfm_segments": [],
            "rfm_points": [],
            "data_quality": {**dataset.quality, "rfm_excluded_customers": 0, "clv_excluded_customers": 0},
        }

    selected = [transaction for transaction in dataset.transactions if range_start <= transaction.day <= range_end]
    bills_by_customer: dict[str, set[str]] = defaultdict(set)
    selected_totals: dict[str, list[Decimal | None]] = defaultdict(list)
    selected_days: dict[str, list[date]] = defaultdict(list)
    for transaction in selected:
        bills_by_customer[transaction.customer_key].add(transaction.bill_no)
        selected_totals[transaction.customer_key].append(transaction.total)
        selected_days[transaction.customer_key].append(transaction.day)

    history = _customer_history(dataset, range_end)
    customer_rows: list[dict[str, Any]] = []
    classification: dict[str, str] = {}
    for key in sorted(bills_by_customer):
        profile = dataset.profiles[key]
        first_visit = _first_visit(profile, history.get(key, []), range_end)
        if first_visit is None:
            customer_type = "unclassified"
        elif range_start <= first_visit <= range_end:
            customer_type = "new"
        elif first_visit < range_start:
            customer_type = "returning"
        else:
            customer_type = "unclassified"
        classification[key] = customer_type
        lifetime_totals = [transaction.total for transaction in history.get(key, [])]
        clv_complete = bool(lifetime_totals) and all(total is not None for total in lifetime_totals)
        clv = sum((total for total in lifetime_totals if total is not None), ZERO)
        customer_rows.append({
            "customer_id": profile.customer_id,
            "frequency": len(bills_by_customer[key]),
            "recency_days": (range_end - max(selected_days[key])).days,
            "monetary_complete": all(total is not None for total in selected_totals[key]),
            "monetary": sum((total for total in selected_totals[key] if total is not None), ZERO),
            "clv_complete": clv_complete,
            "clv": clv,
            "customer_type": customer_type,
        })

    active_customers = len(customer_rows)
    type_counts = Counter(row["customer_type"] for row in customer_rows)
    repeat_customers = sum(row["frequency"] >= 2 for row in customer_rows)
    average_frequency = Decimal(active_customers and sum(row["frequency"] for row in customer_rows)) / active_customers if active_customers else None
    clv_rows = [row for row in customer_rows if row["clv_complete"]]
    average_clv = sum((row["clv"] for row in clv_rows), ZERO) / len(clv_rows) if clv_rows else None

    duration = (range_end - range_start).days + 1
    grain = "daily" if duration <= 62 else "weekly" if duration <= 366 else "monthly"
    activity: list[dict[str, Any]] = []
    for period_start in _period_starts(range_start, range_end, grain):
        period_end = _period_end(period_start, range_end, grain)
        period_customers = {
            transaction.customer_key
            for transaction in selected
            if period_start <= transaction.day <= period_end
        }
        counts = Counter(classification[key] for key in period_customers)
        activity.append({
            "period_start": period_start.isoformat(),
            "active_customers": len(period_customers),
            "new_customers": counts["new"],
            "returning_customers": counts["returning"],
            "unclassified_customers": counts["unclassified"],
        })

    rfm_source = [row for row in customer_rows if row["monetary_complete"]]
    monetary_scores = _monetary_scores(rfm_source)
    rfm_points: list[dict[str, Any]] = []
    for row in rfm_source:
        recency_days = row["recency_days"]
        frequency = row["frequency"]
        recency_score = 5 if recency_days <= 7 else 4 if recency_days <= 30 else 3 if recency_days <= 90 else 2 if recency_days <= 180 else 1
        frequency_score = 5 if frequency >= 10 else 4 if frequency >= 5 else 3 if frequency >= 3 else 2 if frequency == 2 else 1
        monetary_score = monetary_scores[row["customer_id"]]
        rfm_points.append({
            "customer_id": row["customer_id"],
            "recency_days": recency_days,
            "frequency": frequency,
            "monetary": _money(row["monetary"]),
            "r_score": recency_score,
            "f_score": frequency_score,
            "m_score": monetary_score,
            "segment": _rfm_segment(recency_score, frequency_score, monetary_score),
        })
    segment_counts = Counter(point["segment"] for point in rfm_points)

    return {
        "status": "completed",
        "date_range": _date_range(range_start, range_end),
        "grain": grain,
        "summary": {
            "active_customers": active_customers,
            "new_customers": type_counts["new"],
            "returning_customers": type_counts["returning"],
            "unclassified_customers": type_counts["unclassified"],
            "repeat_customers": repeat_customers,
            "repeat_rate_percent": _percent(repeat_customers, active_customers),
            "average_frequency": str(average_frequency.quantize(TWO_PLACES)) if average_frequency is not None else None,
            "average_clv": _money(average_clv.quantize(TWO_PLACES)) if average_clv is not None else None,
        },
        "activity": activity,
        "frequency_histogram": _frequency_histogram(customer_rows),
        "clv_histogram": _clv_histogram(clv_rows),
        "rfm_segments": [
            {"segment": segment, "customers": count}
            for segment, count in sorted(segment_counts.items(), key=lambda item: (-item[1], item[0]))
        ],
        "rfm_points": rfm_points,
        "data_quality": {
            **dataset.quality,
            "rfm_excluded_customers": active_customers - len(rfm_points),
            "clv_excluded_customers": active_customers - len(clv_rows),
        },
    }


def get_customer_cohorts(start_date: date | None, end_date: date | None) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    dataset = _prepare(snapshot)
    _, as_of = _resolve_range(start_date, end_date, dataset)
    if as_of is None:
        return {
            "status": "completed",
            "as_of_date": None,
            "retention_months": MAX_COHORT_OFFSET,
            "total_customer_count": len(dataset.profiles),
            "cohort_customer_count": 0,
            "excluded_customer_count": len(dataset.profiles),
            "exclusion_reasons": {
                "missing_first_visit": len(dataset.profiles),
                "invalid_first_visit": 0,
                "first_visit_after_as_of": 0,
            },
            "cohorts": [],
            "data_quality": dataset.quality,
        }

    history = _customer_history(dataset, as_of)
    cohort_members: dict[str, list[str]] = defaultdict(list)
    exclusion_reasons = {"missing_first_visit": 0, "invalid_first_visit": 0, "first_visit_after_as_of": 0}
    raw_first_visits: dict[str, Any] = {}
    for record in snapshot.sales["records"]["Customers"]:
        key = normalise_header(sales_record_value(record, "Customer ID"))
        if key in dataset.profiles and key not in raw_first_visits:
            raw_first_visits[key] = sales_record_value(record, "First Visit")
    for key, profile in dataset.profiles.items():
        if profile.first_visit is None:
            exclusion_reasons["invalid_first_visit" if _display(raw_first_visits.get(key)) else "missing_first_visit"] += 1
        elif profile.first_visit > as_of:
            exclusion_reasons["first_visit_after_as_of"] += 1
        else:
            cohort_members[profile.first_visit.strftime("%Y-%m")].append(key)

    active_months: dict[str, set[str]] = defaultdict(set)
    for key, transactions in history.items():
        for transaction in transactions:
            active_months[key].add(transaction.day.strftime("%Y-%m"))

    cohorts: list[dict[str, Any]] = []
    for cohort_month in sorted(cohort_members):
        members = cohort_members[cohort_month]
        cohort_start = date.fromisoformat(f"{cohort_month}-01")
        available_offsets = min(MAX_COHORT_OFFSET, _month_diff(cohort_start, _month_start(as_of)))
        retention = []
        for offset in range(available_offsets + 1):
            target_month = _add_months(cohort_start, offset).strftime("%Y-%m")
            retained = sum(target_month in active_months[key] for key in members)
            retention.append({
                "month_offset": offset,
                "active_customers": retained,
                "retention_percent": _percent(retained, len(members)),
            })
        cohorts.append({
            "cohort_month": cohort_month,
            "cohort_size": len(members),
            "retention": retention,
        })

    cohort_customer_count = sum(row["cohort_size"] for row in cohorts)
    return {
        "status": "completed",
        "as_of_date": as_of.isoformat(),
        "retention_months": MAX_COHORT_OFFSET,
        "total_customer_count": len(dataset.profiles),
        "cohort_customer_count": cohort_customer_count,
        "excluded_customer_count": len(dataset.profiles) - cohort_customer_count,
        "exclusion_reasons": exclusion_reasons,
        "cohorts": cohorts,
        "data_quality": dataset.quality,
    }


def get_lapsed_customers(start_date: date | None, end_date: date | None, days: int = 90) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    dataset = _prepare(snapshot)
    _, as_of = _resolve_range(start_date, end_date, dataset)
    if as_of is None:
        return {
            "status": "completed",
            "as_of_date": None,
            "threshold_days": days,
            "total": 0,
            "customers": [],
            "exclusion_reasons": {
                "missing_last_visit": len(dataset.profiles),
                "invalid_last_visit": 0,
                "future_last_visit": 0,
            },
            "data_quality": dataset.quality,
        }

    history = _customer_history(dataset, as_of)
    customers: list[dict[str, Any]] = []
    exclusion_reasons = {"missing_last_visit": 0, "invalid_last_visit": 0, "future_last_visit": 0}
    raw_last_visits: dict[str, Any] = {}
    for record in snapshot.sales["records"]["Customers"]:
        key = normalise_header(sales_record_value(record, "Customer ID"))
        if key in dataset.profiles and key not in raw_last_visits:
            raw_last_visits[key] = sales_record_value(record, "Last Visit")

    for key, profile in dataset.profiles.items():
        if profile.last_visit is None:
            exclusion_reasons["invalid_last_visit" if _display(raw_last_visits.get(key)) else "missing_last_visit"] += 1
            continue
        if profile.last_visit > as_of:
            exclusion_reasons["future_last_visit"] += 1
            continue
        days_since = (as_of - profile.last_visit).days
        if days_since < days:
            continue
        transactions = history.get(key, [])
        totals = [transaction.total for transaction in transactions]
        customers.append({
            "customer_id": profile.customer_id,
            "customer_name": profile.customer_name,
            "phone1": profile.phone1,
            "last_visit": profile.last_visit.isoformat(),
            "days_since_last_visit": days_since,
            "bill_count": len({transaction.bill_no for transaction in transactions}),
            "lifetime_value": _money(sum((total for total in totals if total is not None), ZERO)) if all(total is not None for total in totals) else None,
        })
    customers.sort(key=lambda row: (-row["days_since_last_visit"], row["customer_id"].casefold()))
    return {
        "status": "completed",
        "as_of_date": as_of.isoformat(),
        "threshold_days": days,
        "total": len(customers),
        "customers": customers,
        "exclusion_reasons": exclusion_reasons,
        "data_quality": dataset.quality,
    }


def get_customer_concentration(start_date: date | None, end_date: date | None) -> dict[str, Any]:
    snapshot = get_data_cache().get()
    dataset = _prepare(snapshot)
    _, as_of = _resolve_range(start_date, end_date, dataset)
    if as_of is None:
        return {
            "status": "completed",
            "as_of_date": None,
            "total_customer_count": len(dataset.profiles),
            "included_customer_count": 0,
            "excluded_customer_count": len(dataset.profiles),
            "total_revenue": "0",
            "top_10_percent_revenue_share": None,
            "top_20_percent_revenue_share": None,
            "gini_coefficient": None,
            "points": [],
            "data_quality": dataset.quality,
        }

    history = _customer_history(dataset, as_of)
    valued_customers: list[tuple[str, Decimal]] = []
    excluded_customers = 0
    for key in dataset.profiles:
        totals = [transaction.total for transaction in history.get(key, [])]
        if any(total is None for total in totals):
            excluded_customers += 1
        else:
            valued_customers.append((key, sum(totals, ZERO)))
    valued_customers.sort(key=lambda item: (item[1], item[0]))
    total_revenue = sum((value for _, value in valued_customers), ZERO)
    points = [{"customer_share": "0.00", "revenue_share": "0.00", "cumulative_revenue": "0"}]
    cumulative = ZERO
    for index, (_, value) in enumerate(valued_customers, start=1):
        cumulative += value
        points.append({
            "customer_share": str((Decimal(index) * PERCENT / len(valued_customers)).quantize(TWO_PLACES)),
            "revenue_share": str((cumulative * PERCENT / total_revenue).quantize(TWO_PLACES)) if total_revenue else "0.00",
            "cumulative_revenue": _money(cumulative),
        })

    descending = sorted((value for _, value in valued_customers), reverse=True)
    top_10_n = ceil(len(descending) * 0.10)
    top_20_n = ceil(len(descending) * 0.20)
    top_10 = sum(descending[:top_10_n], ZERO)
    top_20 = sum(descending[:top_20_n], ZERO)
    count = len(valued_customers)
    gini = None
    if count and total_revenue:
        weighted = sum((Decimal(index) * value for index, (_, value) in enumerate(valued_customers, start=1)), ZERO)
        gini = str(((Decimal(count) + 1) / Decimal(count) - Decimal(2) * weighted / (Decimal(count) * total_revenue)).quantize(TWO_PLACES))

    return {
        "status": "completed",
        "as_of_date": as_of.isoformat(),
        "total_customer_count": len(dataset.profiles),
        "included_customer_count": count,
        "excluded_customer_count": excluded_customers,
        "total_revenue": _money(total_revenue),
        "top_10_percent_revenue_share": _percent(top_10, total_revenue),
        "top_20_percent_revenue_share": _percent(top_20, total_revenue),
        "gini_coefficient": gini,
        "points": points,
        "data_quality": dataset.quality,
    }
