import asyncio
import json
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from conftest import catalog_product, sales_sheets, snapshot_from_sheets
from main import app


def _snapshot():
    sheets = sales_sheets(
        bills=[
            ["B-101", "C-101", "01/12/2026", "10:00", "Cash", "5", "5", "150", "20", ""],
            ["B-102", "C-202", "02/12/2026", "11:00", "GPay", "", "", "90", "30", ""],
            ["B-INVALID", "", "not-a-date", "", "Cash", "", "", "invalid", "", ""],
        ],
        items=[
            ["B-101", "C-101", "Cotton Comfy", "4", "2", "80", "80", "Colour of the Week", "20", "140", "Catalog"],
            ["B-102", "C-202", "Bag Handles", "Red", "1", "90", "90", "", "30", "90", "Misc"],
            ["MISSING-BILL", "", "Bag Handles", "Blue", "invalid", "80", "80", "", "20", "invalid", "Misc"],
        ],
        customers=[
            ["C-101", "Sara Patel", "9876543210", "", "01/12/2026", "01/12/2026", "150", "1", "10"],
            ["", "Missing ID", "5550001234", "", "", "", "0", "0", "0"],
            ["DUP-1", "Duplicate One", "", "", "", "", "0", "0", "0"],
            [" dup 1 ", "Duplicate Two", "", "", "", "", "0", "0", "0"],
            ["C-202", "Morgan Lee", "", "1112223333", "02/12/2026", "02/12/2026", "90", "1", "5"],
        ],
        profit=[
            ["Cotton Comfy", "4", "40", "999", "999", "999", "999", "999", "999", "999", "999"],
            ["Bag Handles", "Red", "30", "999", "999", "999", "999", "999", "999", "999", "999"],
        ],
    )
    products = [
        catalog_product(
            category="Yarn",
            sub_category="Cotton",
            item="Cotton Comfy",
            shade="4",
            packet_size=6,
            hook_stock=2,
            upind=1,
            uppack=2,
            hook_bhiwandi=1,
            cash_price=80,
            gpay_price=85,
        ),
        catalog_product(
            category="Accessories",
            sub_category="Tools",
            item="Bag Handles",
            shade="Red",
            packet_size=None,
            hook_stock=None,
            upind=0,
            uppack=0,
            hook_bhiwandi=0,
            cash_price=90,
            gpay_price=90,
        ),
    ]
    return snapshot_from_sheets(
        sheets,
        catalog_products=products,
        include_transactions=True,
    )


def _post(app, path, payload):
    sent = []
    body = json.dumps(payload).encode("utf-8")
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "root_path": "",
        "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode("ascii"))],
        "server": ("testserver", 80),
        "client": ("testclient", 123),
        "state": {},
    }

    async def receive():
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message):
        sent.append(message)

    asyncio.run(app(scope, receive, send))
    status = next(message["status"] for message in sent if message["type"] == "http.response.start")
    response_body = b"".join(message.get("body", b"") for message in sent if message["type"] == "http.response.body")
    return status, json.loads(response_body)


def _get(app, path, query_string=""):
    sent = []
    request_sent = False
    raw_path = path.encode("ascii")

    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": path,
        "raw_path": raw_path,
        "query_string": query_string.encode("ascii"),
        "root_path": "",
        "headers": [],
        "server": ("testserver", 80),
        "client": ("testclient", 123),
        "state": {},
    }

    async def receive():
        nonlocal request_sent
        if request_sent:
            return {"type": "http.disconnect"}
        request_sent = True
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        sent.append(message)

    asyncio.run(app(scope, receive, send))
    response = next(message for message in sent if message["type"] == "http.response.start")
    body = b"".join(
        message.get("body", b"")
        for message in sent
        if message["type"] == "http.response.body"
    )
    return response["status"], json.loads(body)


@pytest.fixture
def api_snapshot(monkeypatch):
    for name in (
        "TNM_BASIC_AUTH_USER",
        "TNM_BASIC_AUTH_PASSWORD",
        "VERCEL",
    ):
        monkeypatch.delenv(name, raising=False)

    snapshot = _snapshot()
    cache = SimpleNamespace(get=lambda: snapshot)

    monkeypatch.setattr("app.services.analytics.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.customers.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.customer_metrics.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.trends.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.products.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.market_basket.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.restocking.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.colour_of_week.get_data_cache", lambda: cache)
    return snapshot


def test_overview_api_preserves_historical_analytics_baseline(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/overview",
        "start_date=2026-12-01&end_date=2026-12-02",
    )

    assert status == 200
    assert payload["date_range"] == {
        "start_date": "2026-12-01",
        "end_date": "2026-12-02",
    }
    assert payload["metrics"] == {
        "collected_revenue": "240",
        "matched_product_revenue": "230",
        "recorded_item_profit": "50",
        "bill_count": 2,
        "units_sold": "3",
        "items_per_bill": "1.50",
        "average_collected_bill_value": "120.00",
    }
    assert [
        (row["date"], row["collected_revenue"], row["recorded_item_profit"])
        for row in payload["daily_trend"]
    ] == [
        ("2026-12-01", "150", "20"),
        ("2026-12-02", "90", "30"),
    ]
    assert payload["data_quality"]["orphan_bill_item_rows"] == 1


def test_colour_of_the_week_api_uses_tagged_bill_items(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/colour-of-the-week",
        "start_date=2026-12-01&end_date=2026-12-02",
    )

    assert status == 200
    assert payload["reason"] == "Colour of the Week"
    assert payload["summary"]["line_count"] == 1
    assert payload["summary"]["matched_product_revenue"] == "140"
    assert payload["summary"]["units_sold"] == "2"
    assert payload["colours"][0]["item"] == "Cotton Comfy"
    assert payload["colours"][0]["shade"] == "4"


def test_restocking_analysis_api_returns_low_stock_and_suggestions(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/restocking/analysis",
        "start_date=2026-12-01&end_date=2026-12-02&threshold=2",
    )

    assert status == 200
    assert payload["summary"]["low_stock_items"] == 1
    assert payload["categories"][0]["items"][0]["item"] == "Bag Handles"
    assert payload["recommendations"][0]["recommendation"] == "review"


def test_restocking_analysis_api_rejects_reversed_dates(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/restocking/analysis",
        "start_date=2026-12-03&end_date=2026-12-02",
    )

    assert status == 422
    assert "start_date must be on or before end_date" in payload["detail"]


def test_customer_api_keeps_partial_search_pagination_and_unpaged_summary(api_snapshot):
    status, payload = _get(
        app,
        "/api/customers",
        "search=101&limit=1&offset=0",
    )

    assert status == 200
    assert payload["total"] == 1
    assert payload["limit"] == 1
    assert payload["offset"] == 0
    assert payload["customers"][0]["customer_id"] == "C-101"
    assert payload["summary"] == {
        "customer_count": 5,
        "unique_customer_count": 2,
        "duplicate_customer_ids": 1,
        "rows_missing_customer_id": 1,
    }


def test_profitability_api_adds_waterfall_trend_leakage_and_margin_pareto(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/profitability",
        "start_date=2026-12-01&end_date=2026-12-02",
    )

    assert status == 200
    assert payload["summary"]["matched_product_revenue"] == "230"
    assert payload["summary"]["recorded_item_profit"] == "50"
    assert payload["waterfall"]["gross_profit"] == "50"
    assert payload["waterfall"]["gross_profit_variance"] == "0"
    assert payload["waterfall"]["profit_after_charges"] == "40"
    assert payload["margin_trend"]["grain"] == "daily"
    assert len(payload["margin_trend"]["series"]) == 2
    assert payload["discount_leakage"]["matched_line_count"] == 2
    assert payload["discount_leakage"]["sold_revenue"] == "230"
    assert payload["margin_pareto"]["total_profit"] == "50"
    assert payload["margin_pareto"]["products"][-1]["cumulative_profit_percent"] == "100.00"


def test_customer_analytics_routes_return_each_group(api_snapshot):
    segment_status, segments = _get(
        app,
        "/api/customers/analytics/segments",
        "start_date=2026-12-01&end_date=2026-12-02",
    )
    cohort_status, cohorts = _get(
        app,
        "/api/customers/analytics/cohorts",
        "end_date=2026-12-02",
    )
    lapsed_status, lapsed = _get(
        app,
        "/api/customers/analytics/lapsed",
        "end_date=2026-12-02&days=1",
    )
    concentration_status, concentration = _get(
        app,
        "/api/customers/analytics/concentration",
        "end_date=2026-12-02",
    )

    assert segment_status == cohort_status == lapsed_status == concentration_status == 200
    assert segments["summary"]["active_customers"] == 2
    assert len(segments["rfm_points"]) == 2
    assert cohorts["cohort_customer_count"] == 2
    assert sum(row["cohort_size"] for row in cohorts["cohorts"]) == 2
    assert lapsed["total"] == 1
    assert lapsed["customers"][0]["customer_id"] == "C-101"
    assert concentration["total_revenue"] == "240"
    assert concentration["points"][-1]["revenue_share"] == "100.00"

    invalid_status, invalid_payload = _get(
        app,
        "/api/customers/analytics/segments",
        "start_date=2026-12-03&end_date=2026-12-02",
    )
    assert invalid_status == 422
    assert "start_date" in invalid_payload["detail"]


def test_trends_api_validates_grain_and_returns_series(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/trends",
        "start_date=2026-12-01&end_date=2026-12-02&grain=daily",
    )

    assert status == 200
    assert payload["grain"] == "daily"
    assert payload["latest_complete_period"] == "2026-12-02"
    assert [row["period_start"] for row in payload["series"]] == [
        "2026-12-01",
        "2026-12-02",
    ]

    invalid_status, invalid_payload = _get(
        app,
        "/api/analytics/trends",
        "grain=yearly",
    )

    assert invalid_status == 422
    assert invalid_payload["detail"][0]["loc"][-1] == "grain"


def test_product_affinity_api_includes_cooccurrence_matrix(api_snapshot):
    status, payload = _get(app, "/api/analytics/product-affinity", "min_bills=2")

    assert status == 200
    assert payload["co_occurrence"] == {
        "items": [],
        "matrix": [],
        "truncated": False,
        "excluded_item_count": 0,
    }


def test_inventory_metrics_api_uses_selected_range(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/inventory/metrics",
        "start_date=2026-12-01&end_date=2026-12-02",
    )

    assert status == 200
    assert payload["days"] == 2
    assert payload["summary"]["known_stock_units"] == 0
    assert payload["summary"]["unknown_stock_records"] == 2
    assert payload["summary"]["units_sold"] == "3"
    assert payload["summary"]["stock_turnover"] is None
    assert payload["risk_rows"] == []
    assert sum(Decimal(row["units_sold"]) for row in payload["categories"]) == Decimal("3")

    invalid_status, _ = _get(
        app,
        "/api/analytics/inventory/metrics",
        "start_date=2026-12-03&end_date=2026-12-01",
    )
    assert invalid_status == 422


def test_phase3_rollup_and_ageing_endpoints(api_snapshot):
    status, payload = _get(app, "/api/analytics/products/rollup", "level=item")
    assert status == 200
    assert sum(Decimal(row["matched_product_revenue"]) for row in payload["rows"]) == Decimal("230")
    assert payload["rows"][0]["category_share_percent"] == "100.00"

    status, payload = _get(app, "/api/analytics/inventory/ageing")
    assert status == 200
    assert payload["products"] == []


@pytest.mark.parametrize("window_days", [60, 90])
def test_dead_stock_api_accepts_query_string_windows(api_snapshot, window_days):
    status, payload = _get(
        app,
        "/api/analytics/products/dead-stock",
        f"window_days={window_days}",
    )

    assert status == 200
    assert payload["window_days"] == window_days


def test_dead_stock_api_rejects_unsupported_window(api_snapshot):
    status, payload = _get(
        app,
        "/api/analytics/products/dead-stock",
        "window_days=30",
    )

    assert status == 422
    assert payload["detail"] == "window_days must be either 60 or 90."


def test_restock_log_read_reports_missing_sheet(api_snapshot, monkeypatch):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    service = MagicMock()
    service.spreadsheets.return_value.get.return_value.execute.return_value = {
        "properties": {"timeZone": "Asia/Kolkata"},
        "sheets": [{"properties": {"title": "Bills", "sheetId": 1}}],
    }
    from app.services.restock_log import read_restock_log
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        payload = read_restock_log()
    assert payload["available"] is False
    assert payload["write_enabled"] is True


def test_restock_log_save_requires_explicit_write_opt_in(api_snapshot, monkeypatch):
    monkeypatch.delenv("TNM_ENABLE_RESTOCK_LOG_WRITE", raising=False)
    status, payload = _post(app, "/api/analytics/restocking/log", {"items": [{
        "item": "Cotton Comfy", "shade": "4", "barcode": "000123",
        "restock_from": "Loft", "date": "2026-12-07", "notes": "",
        "current_quantity": 3, "restocked": False,
    }]})
    assert status == 409
    assert "disabled" in payload["detail"]


def test_restock_log_save_validates_payload(api_snapshot):
    status, _ = _post(app, "/api/analytics/restocking/log", {"items": []})
    assert status == 422
