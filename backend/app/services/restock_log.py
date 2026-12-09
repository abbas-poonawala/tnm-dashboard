"""Read and append restock records without changing inventory quantities.

The Google Sheets log is the durable source of truth. Writes are serialized
within this backend process and re-check the log immediately before appending.
Any duplicate blocks the whole request so nothing is silently skipped.
"""
import os
import re
import threading
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any

from fastapi import HTTPException

from app.integrations.google_sheets import get_sheets_service, get_workbook_id

LOG_SHEET_NAME = "Restock Log"
LOG_HEADERS = [
    "Item",
    "Shade / Variant",
    "Barcode ID",
    "Restock from",
    "Date",
    "Time",
    "Notes",
    "Current Quantity [Overall]",
    "Restocked?",
]
VALID_SOURCES = {"Loft", "Bhiwandi", "Supplier"}
MAX_ROWS_PER_WRITE = 500
MAX_NOTE_LENGTH = 1000
_LOG_LOCK = threading.Lock()


def restock_log_write_enabled() -> bool:
    return os.getenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "").strip().lower() in {
        "1", "true", "yes", "on",
    }


def _service():
    return get_sheets_service()


def _spreadsheet_id() -> str:
    return get_workbook_id("hooks")


def _range(tab: str = LOG_SHEET_NAME, columns: str = "A:I") -> str:
    escaped = tab.replace("'", "''")
    return f"'{escaped}'!{columns}"


def _normalise(value: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value or "").casefold())


def _item_key(item: Any, shade: Any, barcode: Any) -> str:
    """Match the Apps Script: item + shade, falling back to barcode."""
    item_name = str(item or "").strip()
    if not item_name:
        raise HTTPException(status_code=422, detail="Every restock item needs an Item name.")
    shade_name = str(shade or "").strip()
    identity = shade_name or str(barcode or "").strip()
    if not identity:
        raise HTTPException(
            status_code=422,
            detail=f"{item_name} needs a shade or barcode so it can be checked for duplicates.",
        )
    return f"{_normalise(item_name)}|{_normalise(identity)}"


def _date_value(value: Any, field: str) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value))
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422, detail=f"{field} must be a valid ISO date (YYYY-MM-DD).",
        ) from exc


def _quantity(value: Any) -> Decimal:
    try:
        quantity = Decimal(str(value if value is not None else 0))
    except (ArithmeticError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="Current quantity must be a number.") from exc
    if not quantity.is_finite() or quantity < 0:
        raise HTTPException(status_code=422, detail="Current quantity must be zero or greater.")
    return quantity


def _validate_item(item: dict[str, Any]) -> dict[str, Any]:
    item_name = str(item.get("item") or "").strip()
    shade = str(item.get("shade") or "").strip()
    barcode = str(item.get("barcode") or "").strip()
    source = str(item.get("restock_from") or "").strip()
    if source not in VALID_SOURCES:
        raise HTTPException(status_code=422, detail="Restock from must be Loft, Bhiwandi, or Supplier.")
    note = str(item.get("notes") or "").strip()
    if len(note) > MAX_NOTE_LENGTH:
        raise HTTPException(status_code=422, detail=f"Notes must be {MAX_NOTE_LENGTH} characters or fewer.")
    return {
        "item": item_name,
        "shade": shade,
        "barcode": barcode,
        "restock_from": source,
        "date": _date_value(item.get("date"), "Date"),
        "notes": note,
        "current_quantity": _quantity(item.get("current_quantity")),
        "restocked": str(item.get("restocked") or "No").strip().casefold() == "yes",
    }


def _metadata(service: Any, spreadsheet_id: str) -> dict[str, Any]:
    return service.spreadsheets().get(
        spreadsheetId=spreadsheet_id,
        fields="sheets.properties",
    ).execute()


def _find_log_sheet(service: Any, spreadsheet_id: str) -> tuple[str | None, list[dict[str, Any]]]:
    response = _metadata(service, spreadsheet_id)
    sheets = response.get("sheets", [])
    match = next((
        sheet for sheet in sheets
        if _normalise(sheet.get("properties", {}).get("title")) == _normalise(LOG_SHEET_NAME)
    ), None)
    return (match.get("properties", {}).get("title") if match else None), sheets


def _check_headers(rows: list[list[Any]]) -> None:
    headers = [str(value or "").strip() for value in (rows[0] if rows else [])]
    actual = [re.sub(r"\s+", " ", value) for value in headers[:len(LOG_HEADERS)]]
    if actual != LOG_HEADERS:
        raise HTTPException(
            status_code=409,
            detail=(
                f'The "{LOG_SHEET_NAME}" sheet headers must be: '
                + " | ".join(LOG_HEADERS)
                + ". Fix the headers or rename the sheet before saving."
            ),
        )


def _read_log(service: Any, spreadsheet_id: str, *, create: bool = False) -> tuple[str, list[list[Any]]]:
    tab, sheets = _find_log_sheet(service, spreadsheet_id)
    if tab is None:
        if not create:
            return LOG_SHEET_NAME, []
        if len(sheets) >= 200:
            raise HTTPException(status_code=409, detail="This workbook has reached the 200-sheet limit.")
        response = service.spreadsheets().batchUpdate(
            spreadsheetId=spreadsheet_id,
            body={"requests": [{"addSheet": {"properties": {"title": LOG_SHEET_NAME}}}]},
        ).execute()
        tab = next(
            reply.get("addSheet", {}).get("properties", {}).get("title")
            for reply in response.get("replies", [])
            if reply.get("addSheet")
        ) or LOG_SHEET_NAME
        service.spreadsheets().values().update(
            spreadsheetId=spreadsheet_id,
            range=_range(tab, "A1:I1"),
            valueInputOption="RAW",
            body={"values": [LOG_HEADERS]},
        ).execute()
        return tab, [LOG_HEADERS]

    response = service.spreadsheets().values().get(
        spreadsheetId=spreadsheet_id,
        range=_range(tab),
        majorDimension="ROWS",
        valueRenderOption="FORMATTED_VALUE",
    ).execute()
    rows = response.get("values", [])
    if not rows:
        if create:
            service.spreadsheets().values().update(
                spreadsheetId=spreadsheet_id,
                range=_range(tab, "A1:I1"),
                valueInputOption="RAW",
                body={"values": [LOG_HEADERS]},
            ).execute()
            rows = [LOG_HEADERS]
        else:
            _check_headers(rows)
    else:
        _check_headers(rows)
    return tab, rows


def _display_value(value: Any) -> Any:
    if value not in (None, ""):
        try:
            number = Decimal(str(value))
            return int(number) if number == number.to_integral_value() else float(number)
        except (ArithmeticError, ValueError):
            return value
    return value


def _display_date(value: Any) -> str:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    for pattern in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d %b %Y"):
        try:
            return datetime.strptime(str(value).strip(), pattern).date().isoformat()
        except ValueError:
            pass
    return str(value or "")


def _display_time(value: Any) -> str:
    if isinstance(value, datetime):
        return value.strftime("%H:%M")
    if isinstance(value, (int, float)):
        total_seconds = round(float(value) * 86400)
        return f"{total_seconds // 3600:02d}:{total_seconds % 3600 // 60:02d}"
    match = re.match(r"^(\d{1,2}):(\d{2})", str(value).strip())
    if match:
        return f"{int(match.group(1)):02d}:{match.group(2)}"
    return str(value or "")


def read_restock_log() -> dict[str, Any]:
    """Read the actual log, including pending/completed and duplicate states."""
    service = _service()
    spreadsheet_id = _spreadsheet_id()
    tab, rows = _read_log(service, spreadsheet_id)
    if not rows:
        return {
            "status": "completed",
            "sheet_name": LOG_SHEET_NAME,
            "available": False,
            "write_enabled": restock_log_write_enabled(),
            "total": 0,
            "summary": {"pending": 0, "restocked": 0, "duplicates": 0, "invalid_rows": 0},
            "records": [],
            "warnings": ["The Restock Log sheet does not exist yet."],
        }

    key_rows: dict[str, list[int]] = {}
    records = []
    invalid_rows = 0
    invalid_numbers = []
    for index, row in enumerate(rows[1:], start=2):
        padded = list(row) + [""] * max(0, len(LOG_HEADERS) - len(row))
        if not any(str(value or "").strip() for value in padded):
            continue
        item, shade, barcode = (str(value or "").strip() for value in padded[:3])
        try:
            key = _item_key(item, shade, barcode)
            key_rows.setdefault(key, []).append(index)
        except HTTPException:
            invalid_rows += 1
            invalid_numbers.append(index)
            key = None
        records.append({
            "row_number": index,
            "key": key,
            "item": item,
            "shade": shade,
            "barcode": barcode,
            "restock_from": str(padded[3] or "").strip(),
            "date": _display_date(padded[4]),
            "time": _display_time(padded[5]),
            "notes": str(padded[6] or "").strip(),
            "current_quantity": _display_value(padded[7]),
            "restocked": str(padded[8] or "").strip().casefold() == "yes",
            "restocked_raw": str(padded[8] or "").strip(),
        })

    duplicate_rows = set()
    for indexes in key_rows.values():
        if len(indexes) > 1:
            duplicate_rows.update(indexes)
    for record in records:
        record["duplicate"] = record["row_number"] in duplicate_rows
    return {
        "status": "completed",
        "sheet_name": tab,
        "available": True,
        "write_enabled": restock_log_write_enabled(),
        "total": len(records),
        "summary": {
            "pending": sum(not record["restocked"] for record in records),
            "restocked": sum(record["restocked"] for record in records),
            "duplicates": len(duplicate_rows),
            "invalid_rows": invalid_rows,
        },
        "records": records,
        "warnings": [
            f"Row {row}: Item and a shade or barcode are required to identify duplicates."
            for row in invalid_numbers
        ],
    }


def save_restock_log(items: list[dict[str, Any]]) -> dict[str, Any]:
    """Append validated rows, rejecting the entire request on any duplicate."""
    if not restock_log_write_enabled():
        raise HTTPException(
            status_code=409,
            detail=(
                "Restock Log writing is disabled. Set TNM_ENABLE_RESTOCK_LOG_WRITE=true "
                "and give the service account Sheets edit access."
            ),
        )
    if not items:
        raise HTTPException(status_code=422, detail="Select at least one item to save.")
    validated = [_validate_item(item) for item in items]
    if len(validated) > MAX_ROWS_PER_WRITE:
        raise HTTPException(status_code=422, detail=f"Save at most {MAX_ROWS_PER_WRITE} items at a time.")
    with _LOG_LOCK:
        service = _service()
        spreadsheet_id = _spreadsheet_id()
        saved_at = datetime.now(timezone.utc)
        tab, rows = _read_log(service, spreadsheet_id, create=True)
        existing_rows: dict[str, list[dict[str, Any]]] = {}
        for index, row in enumerate(rows[1:], start=2):
            padded = list(row) + [""] * max(0, len(LOG_HEADERS) - len(row))
            if not any(str(value or "").strip() for value in padded):
                continue
            item, shade, barcode = (str(value or "").strip() for value in padded[:3])
            try:
                key = _item_key(item, shade, barcode)
            except HTTPException:
                continue
            existing_rows.setdefault(key, []).append({
                "row_number": index,
                "restocked": str(padded[8] or "").strip().casefold() == "yes",
                "restock_from": str(padded[3] or "").strip(),
            })

        duplicates = []
        new_rows = []
        seen: set[str] = set()
        for index, item in enumerate(validated):
            key = _item_key(item["item"], item["shade"], item["barcode"])
            matches = existing_rows.get(key, [])
            if key in seen:
                matches = matches + [{"row_number": None, "restocked": False, "restock_from": item["restock_from"]}]
            if matches:
                duplicates.append({
                    "index": index,
                    "item": item["item"],
                    "shade": item["shade"],
                    "barcode": item["barcode"],
                    "reason": (
                        "Duplicate in this selection"
                        if key in seen else
                        "Already pending in Restock Log"
                        if any(not match["restocked"] for match in matches)
                        else "Already in Restock Log as restocked"
                    ),
                    "matches": matches,
                })
                continue
            seen.add(key)
            new_rows.append(item)

        if duplicates:
            return {
                "status": "duplicates",
                "saved_count": 0,
                "duplicate_count": len(duplicates),
                "duplicates": duplicates,
                "message": "Nothing was written. Remove the duplicate items and try again.",
            }

        values = [[
            item["item"], item["shade"], item["barcode"], item["restock_from"],
            item["date"].isoformat(), saved_at.strftime("%H:%M:%S"),
            item["notes"], float(item["current_quantity"]),
            "Yes" if item["restocked"] else "No",
        ] for item in new_rows]
        service.spreadsheets().values().append(
            spreadsheetId=spreadsheet_id,
            range=_range(tab),
            valueInputOption="RAW",
            insertDataOption="INSERT_ROWS",
            body={"values": values},
        ).execute()

        return {
            "status": "saved",
            "saved_count": len(values),
            "duplicate_count": 0,
            "duplicates": [],
            "message": f"Saved {len(values)} item(s) to the Restock Log.",
        }
