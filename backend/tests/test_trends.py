from datetime import date, datetime, timezone
import pytest

from app.data.cache import DatasetCache
from app.data.schemas import DataSnapshot
from app.services.analytics import build_analytics_precomputation
from app.services.sales import EXPECTED_HEADERS, build_sales_workspace
from app.services.trends import get_trends


def _snapshot(bills, items):
    sheets = {
        "Bills": [EXPECTED_HEADERS["Bills"], *bills],
        "BillItems": [EXPECTED_HEADERS["BillItems"], *items],
        "Customers": [EXPECTED_HEADERS["Customers"]],
        "Profit": [EXPECTED_HEADERS["Profit"]],
    }
    sales = build_sales_workspace(sheets)
    return DataSnapshot(
        catalog={"products": []},
        derived_sales={
            "analytics": build_analytics_precomputation(sales, []),
        },
        sales=sales,
        suppliers={},
        registry=[],
        loaded_at=datetime.now(timezone.utc),
        request_count=0,
        request_counts={},
    )


def _get_trends(monkeypatch, snapshot, **params):
    monkeypatch.setattr(
        "app.services.trends.get_data_cache",
        lambda: DatasetCache(lambda: snapshot),
    )
    return get_trends(**params)


@pytest.mark.parametrize("grain", ["daily", "weekly", "monthly"])
def test_series_totals_equal_bills_sum(monkeypatch, grain):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "02/11/2026", "09:00", "Cash", "", "", "100", "", ""],
            ["B-2", "C-2", "03/11/2026", "10:00", "GPay", "", "", "50", "", ""],
            ["B-3", "C-3", "04/11/2026", "11:00", "Cash", "", "", "25", "", ""],
        ],
        [],
    )

    result = _get_trends(monkeypatch, snapshot, grain=grain)

    assert sum(row["bill_count"] for row in result["series"]) == len(
        snapshot.sales["records"]["Bills"]
    )


def test_week_over_week_change_hand_checked(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "02/11/2026", "09:00", "Cash", "", "", "100", "", ""],
            ["B-2", "C-2", "08/11/2026", "10:00", "Cash", "", "", "50", "", ""],
            ["B-3", "C-3", "09/11/2026", "11:00", "GPay", "", "", "100", "", ""],
            ["B-4", "C-4", "10/11/2026", "12:00", "GPay", "", "", "100", "", ""],
            ["B-5", "C-5", "15/11/2026", "13:00", "Cash", "", "", "100", "", ""],
        ],
        [
            ["B-1", "Article", "A", "1", "80", "20", "80"],
            ["B-2", "Article", "A", "2", "10", "10", "20"],
            ["B-3", "Article", "A", "2", "50", "20", "100"],
            ["B-4", "Article", "A", "1", "40", "10", "40"],
            ["B-5", "Article", "A", "3", "20", "30", "60"],
        ],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=datetime(2026, 11, 2).date(),
        end_date=datetime(2026, 11, 15).date(),
        grain="weekly",
    )

    assert result["period_change"] == {
        "bill_count": {"change": "1", "percent": "50.00"},
        "collected_revenue": {"change": "150", "percent": "100.00"},
        "matched_product_revenue": {"change": "100", "percent": "100.00"},
        "recorded_item_profit": {"change": "30", "percent": "100.00"},
        "items_per_bill": {"change": "0.50", "percent": "33.33"},
        "average_bill_value": {"change": "25.00", "percent": "33.33"},
    }
    assert result["latest_complete_period"] == "2026-11-09"


def test_heatmap_counts_match_bill_times(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "02/11/2026", "09:00", "Cash", "", "", "10", "", ""],
            ["B-2", "C-2", "02/11/2026", "09:45", "Cash", "", "", "10", "", ""],
            ["B-3", "C-3", "03/11/2026", "13:15", "Cash", "", "", "10", "", ""],
            ["B-4", "C-4", "08/11/2026", "11:00 PM", "Cash", "", "", "10", "", ""],
        ],
        [],
    )

    result = _get_trends(monkeypatch, snapshot, grain="daily")
    heatmap = {row["weekday"]: row["hours"] for row in result["weekday_hour_heatmap"]}

    assert len(heatmap) == 7
    assert all(len(hours) == 24 for hours in heatmap.values())
    assert sum(sum(hours) for hours in heatmap.values()) == 4
    assert heatmap["Monday"][9] == 2
    assert heatmap["Tuesday"][13] == 1
    assert heatmap["Sunday"][23] == 1


def test_payment_mix_normalises_case(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "02/11/2026", "09:00", "cash", "", "", "100", "", ""],
            ["B-2", "C-2", "03/11/2026", "10:00", "CASH", "", "", "50", "", ""],
        ],
        [],
    )

    result = _get_trends(monkeypatch, snapshot, grain="daily")

    assert result["payment_mix"] == [
        {
            "payment_mode": "Cash",
            "bill_count": 2,
            "collected_revenue": "150",
        }
    ]


def test_yoy_series_matches_same_period_previous_year(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "15/11/2024", "09:00", "Cash", "", "", "80", "", ""],
            ["B-2", "C-2", "15/11/2025", "10:00", "Cash", "", "", "120", "", ""],
        ],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2025, 11, 15),
        end_date=date(2025, 11, 15),
        grain="daily",
    )

    assert result["yoy_series"] == [
        {
            "period_start": "2025-11-15",
            "previous_year_period_start": "2024-11-15",
            "bill_count": 1,
            "previous_year_bill_count": 1,
            "collected_revenue": "120",
            "previous_year_collected_revenue": "80",
            "matched_product_revenue": "0",
            "previous_year_matched_product_revenue": "0",
            "recorded_item_profit": "0",
            "previous_year_recorded_item_profit": "0",
        }
    ]


def test_seasonality_only_returned_for_more_than_one_year(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "15/11/2024", "09:00", "Cash", "", "", "80", "", ""],
            ["B-2", "C-2", "15/11/2025", "10:00", "Cash", "", "", "120", "", ""],
        ],
        [],
    )

    narrow = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2025, 11, 1),
        end_date=date(2025, 11, 30),
    )
    wide = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2024, 1, 1),
        end_date=date(2025, 12, 31),
    )

    assert "seasonality" not in narrow
    november = next(row for row in wide["seasonality"] if row["month"] == 11)
    assert november["average_collected_revenue"] == "100.00"


def test_festival_share_counts_window_bills_once(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "01/11/2024", "09:00", "Cash", "", "", "100", "", ""],
            ["B-2", "C-2", "10/11/2024", "10:00", "Cash", "", "", "100", "", ""],
        ],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2024, 11, 1),
        end_date=date(2024, 11, 10),
    )

    assert result["festivals"]["bill_count"] == 1
    assert result["festivals"]["bill_share_percent"] == "50.00"
    assert result["festivals"]["collected_revenue"] == "100"
    assert result["festivals"]["revenue_share_percent"] == "50.00"


def test_courier_and_gpay_totals(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "02/11/2026", "09:00", "Cash", "10", "0", "100", "", ""],
            ["B-2", "C-2", "03/11/2026", "10:00", "GPay", "5", "7.5", "50", "", ""],
        ],
        [],
    )

    result = _get_trends(monkeypatch, snapshot)

    assert result["courier_charges"] == "15"
    assert result["gpay_charges"] == "7.5"