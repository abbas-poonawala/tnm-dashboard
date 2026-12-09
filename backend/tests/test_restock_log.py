from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.services.restock_log import (
    LOG_HEADERS,
    read_restock_log,
    restock_log_write_enabled,
    save_restock_log,
)


def _service(rows=None, *, has_log=True):
    service = MagicMock()
    sheets = service.spreadsheets.return_value
    metadata = {
        "properties": {"timeZone": "Asia/Kolkata"},
        "sheets": [
            {"properties": {"title": "Restock Log", "sheetId": 123}},
            {"properties": {"title": "Bills", "sheetId": 2}},
        ] if has_log else [{"properties": {"title": "Bills", "sheetId": 2}}],
    }
    def get_metadata(**kwargs):
        if kwargs.get("body"):
            metadata["sheets"].append({"properties": {"title": "Restock Log", "sheetId": 123}})
        result = MagicMock()
        result.execute.return_value = metadata
        return result
    sheets.get.side_effect = get_metadata
    sheets.values.return_value.get.return_value.execute.return_value = {
        "values": rows if rows is not None else [LOG_HEADERS],
    }
    def batch_update(**kwargs):
        metadata["sheets"].append({"properties": {"title": "Restock Log", "sheetId": 123}})
        result = MagicMock()
        result.execute.return_value = {
            "replies": [{"addSheet": {"properties": {"title": "Restock Log"}}}],
        }
        return result
    sheets.batchUpdate.side_effect = batch_update
    return service


def _item(**overrides):
    item = {
        "item": "Cotton Comfy",
        "shade": "4",
        "barcode": "000123",
        "restock_from": "Loft",
        "date": "2026-12-07",
        "notes": "Refill display",
        "current_quantity": 3,
        "restocked": False,
    }
    item.update(overrides)
    return item


def test_write_flag_defaults_to_disabled(monkeypatch):
    monkeypatch.delenv("TNM_ENABLE_RESTOCK_LOG_WRITE", raising=False)
    assert restock_log_write_enabled() is False
    from app.integrations.google_sheets import get_scopes

    assert get_scopes() == ["https://www.googleapis.com/auth/spreadsheets.readonly"]
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    assert get_scopes() == ["https://www.googleapis.com/auth/spreadsheets"]


def test_read_log_flags_pending_restocked_and_duplicate_rows(monkeypatch):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    rows = [
        LOG_HEADERS,
        ["Cotton Comfy", "4", "000123", "Loft", "07/12/2026", "10:15", "", 3, "No"],
        ["Cotton Comfy", "4", "000123", "Loft", "08/12/2026", "11:15", "", 12, "Yes"],
        ["Bag Handles", "Red", "B-1", "Supplier", "07/12/2026", "12:15", "Ordered", 0, ""],
    ]
    service = _service(rows)
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        result = read_restock_log()
    assert result["summary"] == {"pending": 2, "restocked": 1, "duplicates": 2, "invalid_rows": 0}
    assert result["records"][0]["duplicate"] is True
    assert result["records"][1]["restocked"] is True
    assert result["records"][0]["barcode"] == "000123"


def test_missing_log_is_reported_without_creating_it(monkeypatch):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    service = _service(has_log=False)
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        result = read_restock_log()
    assert result["available"] is False
    service.spreadsheets.return_value.batchUpdate.assert_not_called()


def test_save_creates_exact_headers_and_writes_date_time_and_quantity(monkeypatch):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    service = _service(has_log=False)
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        result = save_restock_log([_item()])
    sheets = service.spreadsheets.return_value
    sheets.values.return_value.append.assert_called_once()
    assert sheets.values.return_value.append.call_args.kwargs["valueInputOption"] == "RAW"
    assert result["status"] == "saved"
    assert result["saved_count"] == 1
    headers = sheets.values.return_value.update.call_args.kwargs["body"]["values"]
    assert headers == [LOG_HEADERS]
    values = sheets.values.return_value.append.call_args.kwargs["body"]["values"]
    assert values[0][:5] == ["Cotton Comfy", "4", "000123", "Loft", "2026-12-07"]
    assert values[0][5]
    assert values[0][7:] == [3.0, "No"]
    assert values[0][2] == "000123"


@pytest.mark.parametrize("restocked", ["No", ""])
def test_save_rejects_existing_pending_duplicate_without_appending(monkeypatch, restocked):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    service = _service([LOG_HEADERS, ["Cotton Comfy", "4", "000123", "Loft", "07/12/2026", "10:00", "", 3, restocked]])
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        result = save_restock_log([_item()])
    assert result["status"] == "duplicates"
    assert result["saved_count"] == 0
    assert result["duplicates"][0]["matches"][0]["row_number"] == 2
    service.spreadsheets.return_value.values.return_value.append.assert_not_called()


def test_save_rejects_already_restocked_duplicate(monkeypatch):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    service = _service([LOG_HEADERS, ["Cotton Comfy", "4", "000123", "Loft", "07/12/2026", "10:00", "", 3, "Yes"]])
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        result = save_restock_log([_item()])
    assert result["duplicates"][0]["reason"] == "Already in Restock Log as restocked"
    service.spreadsheets.return_value.values.return_value.append.assert_not_called()


def test_save_rejects_duplicates_inside_the_same_request(monkeypatch):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    service = _service()
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        result = save_restock_log([_item(), _item(notes="Second entry")])
    assert result["status"] == "duplicates"
    assert result["duplicates"][0]["reason"] == "Duplicate in this selection"
    service.spreadsheets.return_value.values.return_value.append.assert_not_called()


def test_save_is_disabled_without_opt_in(monkeypatch):
    monkeypatch.delenv("TNM_ENABLE_RESTOCK_LOG_WRITE", raising=False)
    with pytest.raises(HTTPException) as error:
        save_restock_log([_item()])
    assert error.value.status_code == 409


def test_save_rejects_wrong_headers(monkeypatch):
    monkeypatch.setenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "true")
    service = _service([["Wrong", "Headers"]])
    with (
        patch("app.services.restock_log.get_sheets_service", return_value=service),
        patch("app.services.restock_log.get_workbook_id", return_value="sheet-id"),
    ):
        with pytest.raises(HTTPException) as error:
            save_restock_log([_item()])
    assert error.value.status_code == 409
    service.spreadsheets.return_value.values.return_value.append.assert_not_called()
