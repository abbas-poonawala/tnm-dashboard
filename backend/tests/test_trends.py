from datetime import date, datetime
import json
import pytest

from conftest import catalog_product, sales_sheets, snapshot_from_sheets

from app.data.cache import DatasetCache
from app.services.trends import get_trends


def _snapshot(bills, items, products=None):
    return snapshot_from_sheets(
        sales_sheets(bills=bills, items=items),
        catalog_products=products or [],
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
            ["B-1", "C-1", "Article", "A", "1", "80", "80", "", "20", "80", "Catalog"],
            ["B-2", "C-2", "Article", "A", "2", "10", "10", "", "10", "20", "Catalog"],
            ["B-3", "C-3", "Article", "A", "2", "50", "50", "", "20", "100", "Catalog"],
            ["B-4", "C-4", "Article", "A", "1", "40", "40", "", "10", "40", "Catalog"],
            ["B-5", "C-5", "Article", "A", "3", "20", "20", "", "30", "60", "Catalog"],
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
        "units_sold": {"change": "3", "percent": "100.00"},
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


def test_monthly_yoy_uses_the_same_elapsed_slice_of_the_prior_month(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "01/11/2024", "09:00", "Cash", "", "", "80", "", ""],
            ["B-2", "C-2", "15/11/2024", "09:00", "Cash", "", "", "40", "", ""],
            ["B-3", "C-3", "20/11/2024", "09:00", "Cash", "", "", "999", "", ""],
            ["B-4", "C-4", "05/11/2025", "09:00", "Cash", "", "", "120", "", ""],
        ],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2025, 11, 1),
        end_date=date(2025, 11, 15),
        grain="monthly",
    )

    assert result["yoy_series"] == [{
        "period_start": "2025-11-01",
        "previous_year_period_start": "2024-11-01",
        "bill_count": 1,
        "previous_year_bill_count": 2,
        "collected_revenue": "120",
        "previous_year_collected_revenue": "120",
        "matched_product_revenue": "0",
        "previous_year_matched_product_revenue": "0",
        "recorded_item_profit": "0",
        "previous_year_recorded_item_profit": "0",
    }]


def test_weekly_yoy_preserves_weekday_and_partial_week_boundaries(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "06/11/2024", "09:00", "Cash", "", "", "80", "", ""],
            ["B-2", "C-1", "10/11/2024", "09:00", "Cash", "", "", "40", "", ""],
            ["B-3", "C-1", "11/11/2024", "09:00", "Cash", "", "", "999", "", ""],
            ["B-4", "C-1", "05/11/2025", "09:00", "Cash", "", "", "120", "", ""],
        ],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2025, 11, 5),
        end_date=date(2025, 11, 9),
        grain="weekly",
    )

    assert result["yoy_series"][0]["previous_year_period_start"] == "2024-11-06"
    assert result["yoy_series"][0]["previous_year_bill_count"] == 2
    assert result["yoy_series"][0]["previous_year_collected_revenue"] == "120"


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


def test_holiday_loader_parses_dates_and_filters_festive_peaks(tmp_path, monkeypatch):
    import app.services.trends as trends_module

    events = [
        {
            "name": "Festive Event",
            "start": "2026-11-03",
            "end": "2026-11-04",
            "festive_peak": True,
            "date_confidence": "Fixed date",
        },
        {
            "name": "Non-festive Event",
            "start": "2026-11-03",
            "end": "2026-11-03",
            "festive_peak": False,
            "date_confidence": "Fixed date",
        },
    ]
    monkeypatch.setattr(trends_module, "__file__", str(tmp_path / "services" / "trends.py"))
    holiday_file = tmp_path / "data" / "holidays.json"
    holiday_file.parent.mkdir()
    holiday_file.write_text(json.dumps({"events": events}), encoding="utf-8")

    loaded = trends_module._load_holiday_events()

    assert loaded == [{
        **events[0],
        "start": date(2026, 11, 3),
        "end": date(2026, 11, 4),
    }]


def test_festival_share_matches_fixed_fixture(monkeypatch):
    events = [{
        "name": "Test Festival",
        "start": date(2026, 11, 3),
        "end": date(2026, 11, 3),
        "festive_peak": True,
        "date_confidence": "Fixed date",
    }]
    monkeypatch.setattr("app.services.trends.HOLIDAY_EVENTS", events)
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "02/11/2026", "09:00", "Cash", "", "", "100", "", ""],
            ["B-2", "C-2", "03/11/2026", "10:00", "Cash", "", "", "50", "", ""],
            ["B-3", "C-3", "04/11/2026", "11:00", "Cash", "", "", "50", "", ""],
        ],
        [["B-2", "C-2", "Cotton Comfy", "4", "1", "40", "40", "", "10", "40", "Catalog"]],
        [catalog_product()],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2026, 11, 2),
        end_date=date(2026, 11, 4),
    )

    assert result["festivals"] == [{
        "name": "Test Festival",
        "start": "2026-11-03",
        "end": "2026-11-03",
        "collected_revenue": "50",
        "bill_count": 1,
        "share_percent": "25.00",
        "date_confidence": "Fixed date",
    }]


def test_festival_events_on_same_day_both_appear(monkeypatch):
    events = [
        {
            "name": "Second Festival",
            "start": date(2026, 11, 3),
            "end": date(2026, 11, 3),
            "festive_peak": True,
            "date_confidence": "Fixed date",
        },
        {
            "name": "First Festival",
            "start": date(2026, 11, 3),
            "end": date(2026, 11, 3),
            "festive_peak": True,
            "date_confidence": "Calendar date",
        },
    ]
    monkeypatch.setattr("app.services.trends.HOLIDAY_EVENTS", events)
    snapshot = _snapshot(
        [["B-1", "C-1", "03/11/2026", "09:00", "Cash", "", "", "100", "", ""]],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2026, 11, 3),
        end_date=date(2026, 11, 3),
    )

    assert [(row["name"], row["share_percent"]) for row in result["festivals"]] == [
        ("First Festival", "100.00"),
        ("Second Festival", "100.00"),
    ]


def test_festival_event_is_clipped_to_range_edge(monkeypatch):
    events = [{
        "name": "Spanning Festival",
        "start": date(2026, 11, 1),
        "end": date(2026, 11, 5),
        "festive_peak": True,
        "date_confidence": "Fixed date",
    }]
    monkeypatch.setattr("app.services.trends.HOLIDAY_EVENTS", events)
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "01/11/2026", "09:00", "Cash", "", "", "80", "", ""],
            ["B-2", "C-2", "02/11/2026", "10:00", "Cash", "", "", "20", "", ""],
            ["B-3", "C-3", "03/11/2026", "11:00", "Cash", "", "", "100", "", ""],
            ["B-4", "C-4", "04/11/2026", "12:00", "Cash", "", "", "200", "", ""],
            ["B-5", "C-5", "05/11/2026", "13:00", "Cash", "", "", "300", "", ""],
        ],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2026, 11, 3),
        end_date=date(2026, 11, 4),
    )

    assert result["festivals"] == [{
        "name": "Spanning Festival",
        "start": "2026-11-03",
        "end": "2026-11-04",
        "collected_revenue": "300",
        "bill_count": 2,
        "share_percent": "100.00",
        "date_confidence": "Fixed date",
    }]


def test_festival_event_without_overlap_is_excluded(monkeypatch):
    events = [{
        "name": "Future Festival",
        "start": date(2026, 11, 5),
        "end": date(2026, 11, 6),
        "festive_peak": True,
        "date_confidence": "Fixed date",
    }]
    monkeypatch.setattr("app.services.trends.HOLIDAY_EVENTS", events)
    snapshot = _snapshot(
        [["B-1", "C-1", "03/11/2026", "09:00", "Cash", "", "", "100", "", ""]],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2026, 11, 2),
        end_date=date(2026, 11, 4),
    )

    assert result["festivals"] == []


def test_festival_events_are_sorted_by_start_then_name(monkeypatch):
    events = [
        {
            "name": "Later",
            "start": date(2026, 11, 4),
            "end": date(2026, 11, 4),
            "festive_peak": True,
            "date_confidence": "Fixed date",
        },
        {
            "name": "Zeta",
            "start": date(2026, 11, 3),
            "end": date(2026, 11, 3),
            "festive_peak": True,
            "date_confidence": "Fixed date",
        },
        {
            "name": "Alpha",
            "start": date(2026, 11, 3),
            "end": date(2026, 11, 3),
            "festive_peak": True,
            "date_confidence": "Fixed date",
        },
    ]
    monkeypatch.setattr("app.services.trends.HOLIDAY_EVENTS", events)
    snapshot = _snapshot(
        [["B-1", "C-1", "03/11/2026", "09:00", "Cash", "", "", "100", "", ""]],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2026, 11, 3),
        end_date=date(2026, 11, 4),
    )

    assert [row["name"] for row in result["festivals"]] == [
        "Alpha",
        "Zeta",
        "Later",
    ]


def test_festival_share_is_none_for_zero_range_revenue(monkeypatch):
    events = [{
        "name": "Zero Revenue Festival",
        "start": date(2026, 11, 3),
        "end": date(2026, 11, 3),
        "festive_peak": True,
        "date_confidence": "Fixed date",
    }]
    monkeypatch.setattr("app.services.trends.HOLIDAY_EVENTS", events)
    snapshot = _snapshot(
        [["B-1", "C-1", "03/11/2026", "09:00", "Cash", "", "", "0", "", ""]],
        [],
    )

    result = _get_trends(
        monkeypatch,
        snapshot,
        start_date=date(2026, 11, 3),
        end_date=date(2026, 11, 3),
    )

    assert result["festivals"][0]["share_percent"] is None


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


def test_series_units_charges_profit_and_margin(monkeypatch):
    snapshot = _snapshot(
        [["B-1", "C-1", "02/11/2024", "09:00", "Cash", "10", "5", "100", "", ""]],
        [["B-1", "C-1", "Article", "A", "2", "80", "80", "", "20", "80", "Catalog"]],
        [catalog_product(item="Article", shade="A")],
    )

    result = _get_trends(monkeypatch, snapshot)

    assert result["series"][0] == {
        "period_start": "2024-11-02",
        "bill_count": 1,
        "collected_revenue": "100",
        "matched_product_revenue": "80",
        "recorded_item_profit": "20",
        "units_sold": "2",
        "items_per_bill": "2.00",
        "courier_charges": "10",
        "gpay_charges": "5",
        "profit_per_bill": "20.00",
        "gross_margin_percent": "25.00",
        "average_bill_value": "100.00",
    }
    assert result["daily_revenue_series"] == [
        {"period_start": "2024-11-02", "collected_revenue": "100"}
    ]


def test_weekday_totals_match_bills(monkeypatch):
    snapshot = _snapshot(
        [
            ["B-1", "C-1", "02/11/2024", "09:00", "Cash", "", "", "100", "", ""],
            ["B-2", "C-2", "03/11/2024", "09:00", "Cash", "", "", "50", "", ""],
        ],
        [],
    )

    result = _get_trends(monkeypatch, snapshot)

    assert [(row["weekday"], row["bill_count"], row["collected_revenue"]) for row in result["weekday_totals"] if row["bill_count"]] == [
        ("Saturday", 1, "100"),
        ("Sunday", 1, "50"),
    ]


def test_zero_revenue_margin_is_none(monkeypatch):
    snapshot = _snapshot(
        [["B-1", "C-1", "02/11/2024", "09:00", "Cash", "", "", "0", "", ""]],
        [["B-1", "C-1", "Article", "A", "1", "0", "0", "", "0", "0", "Catalog"]],
        [catalog_product(item="Article", shade="A")],
    )

    assert _get_trends(monkeypatch, snapshot)["series"][0]["gross_margin_percent"] is None
