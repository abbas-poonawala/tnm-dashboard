from datetime import date
from unittest.mock import patch

import pytest

from conftest import make_snapshot, record

from app.services.customer_metrics import (
    get_customer_cohorts,
    get_customer_concentration,
    get_customer_segments,
    get_lapsed_customers,
)


def _snapshot():
    customers = [
        record(2, **{"Customer ID": "C-0", "Customer Name": "Returning", "First Visit": "15/12/2025", "Last Visit": "15/12/2025"}),
        record(3, **{"Customer ID": "C-1", "Customer Name": "Repeat", "First Visit": "01/01/2026", "Last Visit": "01/03/2026"}),
        record(4, **{"Customer ID": "C-2", "Customer Name": "Recent", "First Visit": "01/02/2026", "Last Visit": "01/02/2026"}),
        record(5, **{"Customer ID": "C-3", "Customer Name": "New", "First Visit": "01/03/2026 9:30 am", "Last Visit": "01/03/2026 9:30 am"}),
        record(6, **{"Customer ID": "C-4", "Customer Name": "No dates"}),
        record(7, **{"Customer ID": "DUP", "Customer Name": "Duplicate one"}),
        record(8, **{"Customer ID": " dup ", "Customer Name": "Duplicate two"}),
        record(9, **{"Customer ID": "", "Customer Name": "Missing ID"}),
    ]
    transactions = [
        {"bill_no": "B-0A", "customer_id": "C-0", "date": "15/12/2025", "final_total": "400"},
        {"bill_no": "B-0B", "customer_id": "C-0", "date": "15/01/2026", "final_total": "400"},
        {"bill_no": "B-1A", "customer_id": "C-1", "date": "01/01/2026", "final_total": "100"},
        {"bill_no": "B-1B", "customer_id": "C-1", "date": "01/02/2026", "final_total": "200"},
        {"bill_no": "B-1C", "customer_id": "C-1", "date": "01/03/2026", "final_total": "150"},
        {"bill_no": "B-2", "customer_id": "C-2", "date": "01/02/2026", "final_total": "50"},
        {"bill_no": "B-3", "customer_id": "C-3", "date": "01/03/2026", "final_total": "300"},
        {"bill_no": "B-DUP", "customer_id": "DUP", "date": "01/03/2026", "final_total": "999"},
    ]
    return make_snapshot(
        sales={"records": {"Customers": customers}},
        derived_sales={"transactions": transactions},
    )


def _call(function, *args, **kwargs):
    class Cache:
        def get(self):
            return _snapshot()

    with patch("app.services.customer_metrics.get_data_cache", return_value=Cache()):
        return function(*args, **kwargs)


def test_segments_counts_active_new_returning_repeat_and_histograms():
    result = _call(get_customer_segments, date(2026, 1, 1), date(2026, 3, 31))

    assert result["summary"]["active_customers"] == 4
    assert result["summary"]["new_customers"] == 3
    assert result["summary"]["returning_customers"] == 1
    assert result["summary"]["repeat_customers"] == 1
    assert result["summary"]["repeat_rate_percent"] == "25.00"
    assert result["summary"]["average_frequency"] == "1.50"
    assert result["summary"]["average_clv"] == "400.00"
    assert [row["customers"] for row in result["frequency_histogram"]] == [3, 0, 1, 0, 0]
    assert [row["customers"] for row in result["clv_histogram"]] == [4, 0, 0, 0, 0]
    assert len(result["rfm_points"]) == 4
    assert {row["segment"] for row in result["rfm_points"]} == {"Potential loyal", "New"}
    assert result["data_quality"]["transactions_duplicate_customer_id"] == 1


def test_segments_marks_invalid_totals_and_excludes_them_from_rfm_and_clv():
    snapshot = _snapshot()
    snapshot.derived_sales["transactions"][1]["final_total"] = "not money"

    class Cache:
        def get(self):
            return snapshot

    with patch("app.services.customer_metrics.get_data_cache", return_value=Cache()):
        result = get_customer_segments(date(2026, 1, 1), date(2026, 3, 31))

    assert result["summary"]["active_customers"] == 4
    assert result["summary"]["repeat_customers"] == 1
    assert result["data_quality"]["transactions_invalid_total"] == 1
    assert result["data_quality"]["rfm_excluded_customers"] == 1
    assert result["data_quality"]["clv_excluded_customers"] == 1
    assert sum(row["customers"] for row in result["clv_histogram"]) == 3


def test_cohort_sizes_reconcile_and_retention_uses_subsequent_bill_months():
    result = _call(get_customer_cohorts, None, date(2026, 3, 31))

    assert result["cohort_customer_count"] == 4
    assert result["total_customer_count"] == 5
    assert result["excluded_customer_count"] == 1
    assert result["exclusion_reasons"]["missing_first_visit"] == 1
    assert [row["cohort_month"] for row in result["cohorts"]] == [
        "2025-12", "2026-01", "2026-02", "2026-03"
    ]
    january = result["cohorts"][1]
    assert january["cohort_size"] == 1
    assert [row["active_customers"] for row in january["retention"]] == [1, 1, 1]
    assert [row["retention_percent"] for row in january["retention"]] == ["100.00"] * 3


def test_lapsed_list_uses_profile_last_visit_and_threshold():
    result = _call(get_lapsed_customers, None, date(2026, 3, 31), 90)

    assert result["total"] == 1
    assert result["customers"][0]["customer_id"] == "C-0"
    assert result["customers"][0]["last_visit"] == "2025-12-15"
    assert result["customers"][0]["days_since_last_visit"] == 106
    assert result["customers"][0]["lifetime_value"] == "800"
    assert result["exclusion_reasons"]["missing_last_visit"] == 1


def test_concentration_curve_reconciles_revenue_and_top_shares():
    result = _call(get_customer_concentration, None, date(2026, 3, 31))

    assert result["included_customer_count"] == 5
    assert result["excluded_customer_count"] == 0
    assert result["total_revenue"] == "1600"
    assert result["top_10_percent_revenue_share"] == "50.00"
    assert result["top_20_percent_revenue_share"] == "50.00"
    assert result["points"][0] == {
        "customer_share": "0.00", "revenue_share": "0.00", "cumulative_revenue": "0"
    }
    assert result["points"][-1]["customer_share"] == "100.00"
    assert result["points"][-1]["revenue_share"] == "100.00"
    assert result["points"][-1]["cumulative_revenue"] == "1600"


def test_invalid_date_range_returns_value_error():
    with pytest.raises(ValueError, match="start_date"):
        _call(get_customer_segments, date(2026, 4, 1), date(2026, 3, 31))


def test_empty_snapshot_returns_complete_empty_response_shapes():
    snapshot = make_snapshot(
        sales={"records": {"Customers": []}},
        derived_sales={"transactions": []},
    )

    class Cache:
        def get(self):
            return snapshot

    with patch("app.services.customer_metrics.get_data_cache", return_value=Cache()):
        segments = get_customer_segments(None, None)
        cohorts = get_customer_cohorts(None, None)
        lapsed = get_lapsed_customers(None, None)
        concentration = get_customer_concentration(None, None)

    assert segments["summary"]["active_customers"] == 0
    assert segments["activity"] == []
    assert cohorts["exclusion_reasons"] == {
        "missing_first_visit": 0,
        "invalid_first_visit": 0,
        "first_visit_after_as_of": 0,
    }
    assert lapsed["exclusion_reasons"] == {
        "missing_last_visit": 0,
        "invalid_last_visit": 0,
        "future_last_visit": 0,
    }
    assert concentration["points"] == []
