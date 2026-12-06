from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation
import re
from typing import Any


def normalise_header(value: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value or "").casefold())


def is_blank(value: Any) -> bool:
    return value is None or not str(value).strip()


def parse_decimal(value: Any) -> Decimal | None:
    if is_blank(value):
        return None

    raw = str(value).strip().replace(",", "").replace("₹", "").replace(" ", "")

    if raw.startswith("(") and raw.endswith(")"):
        raw = f"-{raw[1:-1]}"

    try:
        return Decimal(raw)
    except (InvalidOperation, ValueError):
        return None


def parse_indian_date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if is_blank(value):
        return None

    try:
        return datetime.strptime(str(value).strip(), "%d/%m/%Y").date()
    except ValueError:
        return None


def normalise_payment_mode(value: Any) -> str | None:
    if is_blank(value):
        return None

    raw = str(value).strip()
    canonical = {
        "cash": "Cash",
        "gpay": "GPay",
    }

    return canonical.get(raw.casefold(), raw)


def normalise_item(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip()).casefold()


def normalise_shade(value: Any) -> str:
    return str(value or "").strip().casefold()


def rows_to_records(
    values: list[list[Any]],
) -> tuple[list[str], list[dict[str, Any]]]:
    if not values:
        return [], []

    headers = [str(value or "").strip() for value in values[0]]
    records = []

    for sheet_row, row in enumerate(values[1:], start=2):
        if not any(not is_blank(value) for value in row):
            continue

        record = {
            normalise_header(header): row[index] if index < len(row) else ""
            for index, header in enumerate(headers)
            if header
        }
        record["_row"] = sheet_row
        records.append(record)

    return headers, records


def parse_sheet_datetime(value: Any) -> datetime | None:
    """Parse Sheets-formatted timestamps such as '6/12/2026 2:19:04 am'.

    Dates are always day first (dd/mm/yyyy), matching parse_indian_date.
    """
    if isinstance(value, datetime):
        return value
    if isinstance(value, date):
        return datetime.combine(value, time.min)
    if is_blank(value):
        return None

    # Sheets may format am/pm with a narrow no-break space.
    raw = re.sub(r"[\u202f\u00a0\s]+", " ", str(value)).strip()
    for fmt in (
        "%d/%m/%Y %I:%M:%S %p",
        "%d/%m/%Y %I:%M %p",
        "%d/%m/%Y %H:%M:%S",
        "%d/%m/%Y %H:%M",
        "%d/%m/%Y",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d",
    ):
        try:
            return datetime.strptime(raw, fmt)
        except ValueError:
            continue
    return None
