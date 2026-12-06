from datetime import date, datetime, timezone
from unittest.mock import patch

from app.data.parser import parse_sheet_datetime, rows_to_records
from app.data.schemas import DataSnapshot
from app.services.market_basket import get_incoming_stock

HEADERS = ["Timestamp", "Request ID", "Item", "Shade", "Barcode", "Qty", "Old Stock", "New Stock", "Restock Marked"]


def _snapshot(rows):
    _, records = rows_to_records([HEADERS, *rows])
    return DataSnapshot(
        catalog={}, sales={}, suppliers={}, registry=[], incoming_log=records,
        loaded_at=datetime.now(timezone.utc), request_count=0, request_counts={},
    )


def _run(rows, *args):
    snap = _snapshot(rows)

    class Cache:
        def get(self):
            return snap

    with patch("app.services.market_basket.get_data_cache", return_value=Cache()):
        return get_incoming_stock(*args)


def test_parses_sheet_timestamp_day_first_with_am_pm():
    parsed = parse_sheet_datetime("6/12/2026 2:19:04 am")
    assert parsed == datetime(2026, 12, 6, 2, 19, 4)
    assert parse_sheet_datetime("6/12/2026 2:19:04 pm") == datetime(2026, 12, 6, 14, 19, 4)
    assert parse_sheet_datetime("not a date") is None


def test_reads_old_and_new_stock_and_filters_by_date():
    row = ["6/12/2026 2:19:04 am", "c8ab", "Dewdrop", "1", "DDP-0001", "1", "4", "5", "No"]
    result = _run([row], date(2026, 12, 6), date(2026, 12, 6))
    record = result["records"][0]
    assert record["stock_before"] == "4" and record["stock_after"] == "5"
    assert result["summary"]["received_units"] == 1.0
    assert _run([row], date(2026, 12, 7), date(2026, 12, 31))["total"] == 0


def test_newest_first_across_months():
    rows = [
        ["31/12/2026 9:00:00 am", "a", "X", "1", "b", "1", "0", "1", "No"],
        ["1/1/2027 9:00:00 am", "b", "X", "1", "b", "1", "1", "2", "No"],
        ["2/12/2026 9:00:00 am", "c", "X", "1", "b", "1", "2", "3", "No"],
    ]
    dates = [record["date"] for record in _run(rows)["records"]]
    assert dates == ["1/1/2027 9:00:00 am", "31/12/2026 9:00:00 am", "2/12/2026 9:00:00 am"]
