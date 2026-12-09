import asyncio
import csv
import io
import json
from email import policy
from email.parser import BytesParser
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from conftest import catalog_product, sales_sheets, snapshot_from_sheets
from main import app
from app.services.daily_summary import SummaryDeliveryError, build_daily_summary
from app.services.exports import csv_cell, csv_response
from app.services.operations import build_operations_status
from app.services.settings import (
    OperationsSettings,
    SettingsWriteError,
    get_settings,
    save_settings,
)


def _snapshot():
    sheets = sales_sheets(
        bills=[
            ["B-1", "C-1", "01/12/2026", "10:00", "Cash", "", "", "150", "20", ""],
            ["B-2", "C-2", "02/12/2026", "11:00", "GPay", "", "", "90", "30", ""],
            ["B-3", "C-3", "03/12/2026", "12:00", "Cash", "", "", "200", "120", ""],
        ],
        items=[
            ["B-1", "Cotton Comfy", "4", "2", "80", "20", "140"],
            ["B-2", "Bag Handles", "Red", "1", "90", "30", "90"],
            ["B-3", "= Silk Thread", "Gold", "1", "100", "120", "200"],
        ],
    )
    products = [
        catalog_product(item="Cotton Comfy", shade="4", hook_stock=2, total_stock_units=2),
        catalog_product(
            category="Accessories", item="Bag Handles", shade="Red",
            hook_stock=None, upind=None, uppack=None, hook_bhiwandi=None,
            total_stock_units=None,
        ),
        catalog_product(
            category="Yarn", item="= Silk Thread", shade="Gold", hook_stock=100,
            total_stock_units=100,
        ),
    ]
    return snapshot_from_sheets(sheets, catalog_products=products, include_transactions=True)


@pytest.fixture
def operations_snapshot(monkeypatch):
    for name in ("TNM_BASIC_AUTH_USER", "TNM_BASIC_AUTH_PASSWORD", "VERCEL", "CRON_SECRET"):
        monkeypatch.delenv(name, raising=False)
    snapshot = _snapshot()
    cache = SimpleNamespace(get=lambda: snapshot)
    for module in ("analytics", "products", "customer_metrics", "customers", "trends"):
        monkeypatch.setattr(f"app.services.{module}.get_data_cache", lambda: cache)
    monkeypatch.setattr("app.services.daily_summary.get_data_cache", lambda: cache)
    return snapshot


def _request(method, path, query="", body=b"", headers=()):
    sent = []
    request_sent = False
    scope = {
        "type": "http", "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1", "method": method, "scheme": "http",
        "path": path, "raw_path": path.encode(), "query_string": query.encode(),
        "root_path": "", "headers": list(headers), "server": ("testserver", 80),
        "client": ("testclient", 123), "state": {},
    }

    async def receive():
        nonlocal request_sent
        if request_sent:
            return {"type": "http.disconnect"}
        request_sent = True
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message):
        sent.append(message)

    asyncio.run(app(scope, receive, send))
    start = next(message for message in sent if message["type"] == "http.response.start")
    content = b"".join(
        message.get("body", b"") for message in sent
        if message["type"] == "http.response.body"
    )
    return start["status"], start["headers"], content


def test_targets_and_alert_rules_match_overview_metrics(operations_snapshot):
    settings = OperationsSettings(
        revenue_target=500, profit_target=100, margin_target_percent=40,
        stock_cover_days=14, alert_window_days=30,
    )
    result = build_operations_status(None, None, settings)
    assert result["metrics"]["collected_revenue"] == "440"
    assert result["metrics"]["recorded_item_profit"] == "170"
    targets = {row["key"]: row for row in result["targets"]}
    assert targets["revenue"]["progress_percent"] == 88.0
    assert targets["revenue"]["status"] == "at_risk"
    assert targets["profit"]["status"] == "on_track"
    assert targets["margin"]["actual"] == 39.53
    assert targets["margin"]["status"] == "at_risk"
    alerts = result["alerts"]
    assert alerts["summary"] == {"total": 3, "margin": 2, "stock_out": 1, "high_severity": 0}
    assert alerts["exclusions"]["margin_without_revenue"] == 0
    assert alerts["exclusions"]["stock_unknown_records"] == 1
    assert alerts["alerts"][0]["severity"] == "medium"


def test_zero_targets_are_unavailable_instead_of_dividing_by_zero(operations_snapshot):
    settings = OperationsSettings(revenue_target=0, profit_target=0, margin_target_percent=0)
    result = build_operations_status(None, None, settings)
    assert all(row["progress_percent"] is None for row in result["targets"])
    assert [row["status"] for row in result["targets"]] == ["no_target", "no_target", "no_target"]


def test_settings_round_trip_and_validation(operations_snapshot, monkeypatch, tmp_path):
    path = tmp_path / "settings.json"
    monkeypatch.setenv("TNM_SETTINGS_FILE", str(path))
    settings = OperationsSettings(
        revenue_target=2500, profit_target=500, margin_target_percent=35,
        stock_cover_days=10, alert_window_days=7,
        daily_summary_recipients=["Owner@example.com", "owner@example.com"],
    )
    saved = save_settings(settings)
    assert saved["settings"]["revenue_target"] == 2500
    assert saved["settings"]["daily_summary_recipients"] == ["Owner@example.com"]
    loaded, storage = get_settings()
    assert loaded == settings
    assert storage["editable"] is True
    with pytest.raises(ValidationError):
        OperationsSettings(stock_cover_days=0)
    with pytest.raises(ValidationError):
        OperationsSettings(daily_summary_recipients=["not-an-email"])


def test_environment_settings_are_read_only(operations_snapshot, monkeypatch):
    monkeypatch.setenv("TNM_SETTINGS_JSON", json.dumps({"revenue_target": 42}))
    settings, storage = get_settings()
    assert settings.revenue_target == 42
    assert settings.profit_target == 300000
    assert storage == {"editable": False, "source": "environment", "path": None}
    with pytest.raises(SettingsWriteError):
        save_settings(settings)


def test_operations_status_api_exposes_targets_alerts_and_storage(operations_snapshot, monkeypatch, tmp_path):
    monkeypatch.setenv("TNM_SETTINGS_FILE", str(tmp_path / "settings.json"))
    status, _, content = _request(
        "GET", "/api/operations/status", "start_date=2026-12-01&end_date=2026-12-03",
    )
    assert status == 200
    payload = json.loads(content)
    assert payload["metrics"]["collected_revenue"] == "440"
    assert len(payload["targets"]) == 3
    assert payload["alerts"]["summary"]["total"] == 3
    assert payload["settings_storage"]["editable"] is True


def test_settings_api_put_and_read_only_conflict(operations_snapshot, monkeypatch, tmp_path):
    monkeypatch.setenv("TNM_SETTINGS_FILE", str(tmp_path / "settings.json"))
    body = json.dumps({"revenue_target": 1234}).encode()
    headers = [(b"content-type", b"application/json")]
    status, _, content = _request("PUT", "/api/operations/settings", body=body, headers=headers)
    assert status == 200
    assert json.loads(content)["settings"]["revenue_target"] == 1234
    monkeypatch.setenv("TNM_SETTINGS_JSON", "{}")
    status, _, content = _request("PUT", "/api/operations/settings", body=body, headers=headers)
    assert status == 409
    assert "TNM_SETTINGS_JSON" in json.loads(content)["detail"]


def test_csv_export_escapes_formulas_and_streams_full_rows(operations_snapshot):
    filename, body = csv_response("products.csv", [{
        "item": "=SUM(A1)", "profit": -5, "note": "line one\nline two", "missing": None,
    }])
    assert filename == "products.csv"
    assert body.startswith(b"\xef\xbb\xbf")
    rows = list(csv.DictReader(io.StringIO(body.decode("utf-8-sig"))))
    assert rows[0]["item"] == "'=SUM(A1)"
    assert rows[0]["profit"] == "-5"
    assert rows[0]["note"] == "line one\nline two"
    assert rows[0]["missing"] == ""
    assert csv_cell(True) == "true"

    status, headers, content = _request(
        "GET", "/api/exports/products.csv", "start_date=2026-12-01&end_date=2026-12-03",
    )
    assert status == 200
    assert (b"content-type", b"text/csv; charset=utf-8") in headers
    assert (b"cache-control", b"no-store") in headers
    assert b'filename="products.csv"' in dict(headers)[b"content-disposition"]
    rows = list(csv.DictReader(io.StringIO(content.decode("utf-8-sig"))))
    assert len(rows) == 3
    assert next(row for row in rows if row["item"] == "'= Silk Thread")


def test_daily_summary_uses_latest_data_day_and_sends_once(operations_snapshot, monkeypatch):
    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            assert (host, port) == ("smtp.example.com", 587)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self, context):
            assert context is not None

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setenv("TNM_SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("TNM_SMTP_FROM", "reports@example.com")
    monkeypatch.setattr("app.services.daily_summary.smtplib.SMTP", FakeSMTP)
    settings = OperationsSettings(
        revenue_target=500, profit_target=100, margin_target_percent=40,
        daily_summary_recipients=["owner@example.com"],
    )
    summary = build_daily_summary(settings)
    assert summary["date_range"] == {"start_date": "2026-11-04", "end_date": "2026-12-03"}
    assert summary["metrics"]["collected_revenue"] == "440"
    assert summary["metrics"]["recorded_item_profit"] == "170"
    assert summary["delivery"] == {"status": "sent", "reason": None, "sent": 1}
    assert len(sent) == 1
    message = BytesParser(policy=policy.default).parsebytes(sent[0].as_bytes())
    assert message["To"] == "owner@example.com"
    assert "Collected revenue: INR 440.00" in message.get_body(preferencelist=("plain",)).get_content()


def test_daily_summary_fails_loudly_without_delivery_configuration(operations_snapshot, monkeypatch):
    for name in ("TNM_SMTP_HOST", "TNM_SMTP_FROM", "TNM_SMTP_USERNAME"):
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(SummaryDeliveryError, match="delivery is not configured"):
        build_daily_summary(OperationsSettings())


def test_cron_requires_bearer_secret_when_configured(operations_snapshot, monkeypatch):
    monkeypatch.setenv("CRON_SECRET", "test-cron-secret-at-least-16")
    monkeypatch.setenv("TNM_BASIC_AUTH_USER", "user")
    monkeypatch.setenv("TNM_BASIC_AUTH_PASSWORD", "password")
    status, _, _ = _request("GET", "/api/cron/daily-summary", "dry_run=true")
    assert status == 401
    status, _, _ = _request(
        "GET", "/api/cron/daily-summary", "dry_run=true",
        headers=[(b"authorization", b"Bearer wrong")],
    )
    assert status == 401
    status, _, content = _request(
        "GET", "/api/cron/daily-summary", "dry_run=true",
        headers=[(b"authorization", b"Bearer test-cron-secret-at-least-16")],
    )
    assert status == 200
    assert json.loads(content)["delivery"]["status"] == "preview"


def test_local_cron_can_fall_back_to_basic_auth(operations_snapshot, monkeypatch):
    import base64

    monkeypatch.setenv("TNM_BASIC_AUTH_USER", "user")
    monkeypatch.setenv("TNM_BASIC_AUTH_PASSWORD", "password")
    status, _, _ = _request("GET", "/api/cron/daily-summary", "dry_run=true")
    assert status == 401
    token = base64.b64encode(b"user:password").decode()
    status, _, _ = _request(
        "GET", "/api/cron/daily-summary", "dry_run=true",
        headers=[(b"authorization", f"Basic {token}".encode())],
    )
    assert status == 200


def test_vercel_cron_without_secret_fails_closed(operations_snapshot, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("CRON_SECRET", raising=False)
    status, _, content = _request("GET", "/api/cron/daily-summary", "dry_run=true")
    assert status == 503
    assert json.loads(content)["detail"] == "Cron authentication is not configured."
