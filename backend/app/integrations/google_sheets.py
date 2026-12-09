
import json
import os
import re
from pathlib import Path

from dotenv import load_dotenv
from google.oauth2 import service_account
from googleapiclient.discovery import build


PROJECT_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(PROJECT_ROOT / ".env.local", override=True)

READ_SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets.readonly"
]
WRITE_SCOPE = "https://www.googleapis.com/auth/spreadsheets"


def get_scopes() -> list[str]:
    """Keep existing deployments read-only unless log writes are enabled."""
    if os.getenv("TNM_ENABLE_RESTOCK_LOG_WRITE", "").strip().lower() in {
        "1", "true", "yes", "on",
    }:
        return [WRITE_SCOPE]
    return list(READ_SCOPES)

WORKBOOKS = {
    "hooks": "TNM_HOOKS",
    "loft": "TNM_LOFT",
    "godown": "TNM_GODOWN",
    "supplier": "TNM_SUPPLIER",
}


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
        scopes=get_scopes(),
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
