
import json
import os
import re
from pathlib import Path

from dotenv import load_dotenv
from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError


PROJECT_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(PROJECT_ROOT / ".env.local", override=True)

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets.readonly"
]

WORKBOOKS = {
    "hooks": "TNM_HOOKS",
    "loft": "TNM_LOFT",
    "godown": "TNM_GODOWN",
    "supplier": "TNM_SUPPLIER",
}


def normalise(value):
    return re.sub(r"[^a-z0-9]", "", str(value or "").casefold())


def get_credentials():
    raw_credentials = os.getenv("TNM_SERVICE_ACCOUNT_JSON")

    if raw_credentials:
        try:
            credentials_info = json.loads(raw_credentials)
        except json.JSONDecodeError as exc:
            raise ValueError(
                "TNM_SERVICE_ACCOUNT_JSON contains invalid JSON"
            ) from exc
    else:
        credentials_file = (
            PROJECT_ROOT
            / "backend"
            / "credentials"
            / "google-service-account.json"
        )

        if not credentials_file.exists():
            raise ValueError(
                "Google service account credentials were not found"
            )

        with credentials_file.open("r", encoding="utf-8") as file:
            credentials_info = json.load(file)

    return service_account.Credentials.from_service_account_info(
        credentials_info,
        scopes=SCOPES,
    )


def get_sheets_service():
    credentials = get_credentials()

    return build(
        "sheets",
        "v4",
        credentials=credentials,
        cache_discovery=False,
    )


def extract_spreadsheet_id(value: str) -> str:
    value = value.strip()

    if "docs.google.com" in value:
        match = re.search(
            r"/spreadsheets/d/([a-zA-Z0-9_-]+)",
            value,
        )

        if not match:
            raise ValueError("Invalid Google Sheets URL")

        return match.group(1)

    return value


def get_workbook_id(workbook: str) -> str:
    env_name = WORKBOOKS.get(workbook)

    if not env_name:
        raise ValueError(f"Unknown workbook: {workbook}")

    value = os.getenv(env_name)

    if not value:
        raise ValueError(f"{env_name} is not configured")

    return extract_spreadsheet_id(value)


def get_workbook_metadata(workbook: str) -> dict:
    spreadsheet_id = get_workbook_id(workbook)
    service = get_sheets_service()

    result = (
        service.spreadsheets()
        .get(
            spreadsheetId=spreadsheet_id,
            fields="spreadsheetId,properties.title,sheets.properties",
        )
        .execute()
    )

    sheet_names = [
        sheet["properties"]["title"]
        for sheet in result.get("sheets", [])
    ]

    return {
        "workbook": workbook,
        "spreadsheet_id": result["spreadsheetId"],
        "title": result["properties"]["title"],
        "sheets": sheet_names,
    }


def get_workbook_previews(workbook: str) -> dict:
    """
    Read the first five rows of workbook tabs.

    Godown is deliberately excluded because its only permitted
    data read is Dewdrop's shade mapping.
    """
    if workbook == "godown":
        raise ValueError(
            "Godown previews are disabled. Only Dewdrop original "
            "number mappings may be read."
        )

    spreadsheet_id = get_workbook_id(workbook)
    service = get_sheets_service()

    metadata = (
        service.spreadsheets()
        .get(
            spreadsheetId=spreadsheet_id,
            fields="properties.title,sheets.properties",
        )
        .execute()
    )

    sheet_names = [
        sheet["properties"]["title"]
        for sheet in metadata.get("sheets", [])
    ]

    ranges = []

    for name in sheet_names:
        escaped_name = name.replace("'", "''")
        end_col = "I" if workbook == "hooks" else "L"
        ranges.append(f"'{escaped_name}'!A1:{end_col}5")

    if not ranges:
        return {
            "workbook": workbook,
            "title": metadata["properties"]["title"],
            "sheets": [],
        }

    response = (
        service.spreadsheets()
        .values()
        .batchGet(
            spreadsheetId=spreadsheet_id,
            ranges=ranges,
            majorDimension="ROWS",
            valueRenderOption="FORMATTED_VALUE",
        )
        .execute()
    )

    previews = []

    for result in response.get("valueRanges", []):
        previews.append({
            "range": result.get("range"),
            "preview": result.get("values", []),
        })

    return {
        "workbook": workbook,
        "title": metadata["properties"]["title"],
        "sheet_count": len(sheet_names),
        "sheets": previews,
    }


def get_workbook_headers(workbook: str) -> dict:
    """
    Read header rows only.

    Godown is excluded from general header scans.
    """
    if workbook == "godown":
        raise ValueError(
            "General Godown header scans are disabled. "
            "Use the Dewdrop original number mapping only."
        )

    spreadsheet_id = get_workbook_id(workbook)
    service = get_sheets_service()

    metadata = (
        service.spreadsheets()
        .get(
            spreadsheetId=spreadsheet_id,
            fields="properties.title,sheets.properties",
        )
        .execute()
    )

    skip_tabs = {
        "hooks": {
            "dashboard", "customers", "alternate shades", "profit",
            "misc sales", "bill", "bills", "billitems", "bill check",
            "skipped bills", "pending ops", "pointsconfig",
            "loft fallback log", "restock log", "incoming log",
            "registry", "restock requests",
        },
        "loft": {
            "settings", "registry", "daily orders", "order log",
            "pending transfers", "whatsapp links", "dashboard",
        },
        "supplier": set(),
    }

    header_ranges = []
    included_tabs = []

    for sheet in metadata.get("sheets", []):
        name = sheet["properties"]["title"]

        if name.strip().casefold() in skip_tabs.get(workbook, set()):
            continue

        escaped_name = name.replace("'", "''")
        end_col = "I" if workbook == "hooks" else "L"

        header_ranges.append(
            f"'{escaped_name}'!A1:{end_col}1"
        )
        included_tabs.append(name)

    if not header_ranges:
        return {
            "workbook": workbook,
            "title": metadata["properties"]["title"],
            "tabs_scanned": 0,
            "sheets": [],
        }

    response = (
        service.spreadsheets()
        .values()
        .batchGet(
            spreadsheetId=spreadsheet_id,
            ranges=header_ranges,
            majorDimension="ROWS",
            valueRenderOption="FORMATTED_VALUE",
        )
        .execute()
    )

    sheets = []

    for name, result in zip(
        included_tabs,
        response.get("valueRanges", []),
    ):
        rows = result.get("values", [])
        headers = rows[0] if rows else []

        sheets.append({
            "name": name,
            "headers": headers,
            "has_headers": bool(headers),
        })

    return {
        "workbook": workbook,
        "title": metadata["properties"]["title"],
        "tabs_scanned": len(sheets),
        "sheets": sheets,
    }


def get_sheet_values(workbook: str, range_name: str) -> list:
    spreadsheet_id = get_workbook_id(workbook)
    service = get_sheets_service()

    result = (
        service.spreadsheets()
        .values()
        .get(
            spreadsheetId=spreadsheet_id,
            range=range_name,
            valueRenderOption="FORMATTED_VALUE",
        )
        .execute()
    )

    return result.get("values", [])


def get_hooks_registry() -> list:
    rows = get_sheet_values("hooks", "'Registry'!A1:C")

    registry = []

    for row in rows[1:]:
        row = row + [""] * (3 - len(row))

        item, tab_name, packet_size = row[:3]

        if not item or not tab_name:
            continue

        registry.append({
            "item": item.strip(),
            "tab_name": tab_name.strip(),
            "packet_size": packet_size.strip(),
        })

    return registry


def get_dewdrop_original_numbers() -> dict:
    """
    Read only the Dewdrop shade key in Godown column A
    and ORIGINAL NUMBERS in column F.

    Godown row 2 contains the headers.
    Data starts on row 3.

    Returns shade-keyed records for matching against Hooks.
    No other Godown columns or tabs are read as data.
    """
    try:
        metadata = get_workbook_metadata("godown")
    except Exception as exc:
        return {
            "available": False,
            "values": [],
            "warning": (
                "Could not access the Godown workbook for "
                f"Dewdrop original numbers: {exc}"
            ),
        }

    tab_name = next(
        (
            name for name in metadata["sheets"]
            if normalise(name) == "dewdrop"
        ),
        None,
    )

    if tab_name is None:
        return {
            "available": False,
            "values": [],
            "warning": "Godown Dewdrop tab is unavailable.",
        }

    escaped_name = tab_name.replace("'", "''")

    try:
        service = get_sheets_service()
        spreadsheet_id = get_workbook_id("godown")

        response = (
            service.spreadsheets()
            .values()
            .batchGet(
                spreadsheetId=spreadsheet_id,
                ranges=[
                    f"'{escaped_name}'!A2:A",
                    f"'{escaped_name}'!F2:F",
                ],
                majorDimension="ROWS",
                valueRenderOption="FORMATTED_VALUE",
            )
            .execute()
        )

        value_ranges = response.get("valueRanges", [])

        if len(value_ranges) != 2:
            raise ValueError(
                "Godown did not return both Dewdrop mapping columns."
            )

        shade_rows = value_ranges[0].get("values", [])
        original_rows = value_ranges[1].get("values", [])

        shade_header = (
            shade_rows[0][0].strip()
            if shade_rows and shade_rows[0]
            else ""
        )
        original_header = (
            original_rows[0][0].strip()
            if original_rows and original_rows[0]
            else ""
        )

        if not shade_header:
            return {
                "available": False,
                "values": [],
                "warning": (
                    "Godown Dewdrop column A is missing its "
                    "shade-number header in A2."
                ),
            }

        if normalise(original_header) != "originalnumbers":
            return {
                "available": False,
                "values": [],
                "warning": (
                    "Godown Dewdrop F2 is missing the "
                    "ORIGINAL NUMBERS header."
                ),
            }

        shade_data = shade_rows[1:]
        original_data = original_rows[1:]

        row_count = max(len(shade_data), len(original_data))
        mappings = []

        for index in range(row_count):
            shade_row = (
                shade_data[index]
                if index < len(shade_data)
                else []
            )
            original_row = (
                original_data[index]
                if index < len(original_data)
                else []
            )

            shade = (
                str(shade_row[0]).strip()
                if shade_row and str(shade_row[0]).strip()
                else None
            )
            original_number = (
                str(original_row[0]).strip()
                if original_row and str(original_row[0]).strip()
                else None
            )

            if shade is None:
                continue

            mappings.append({
                "shade": shade,
                "original_number": original_number,
            })

        return {
            "available": True,
            "values": mappings,
            "warning": None,
        }

    except Exception as exc:
        return {
            "available": False,
            "values": [],
            "warning": (
                "Could not read the Dewdrop original number "
                f"mapping from Godown: {exc}"
            ),
        }
