from collections import Counter
from datetime import datetime, timezone
from typing import Any

from app.data.schemas import DataSnapshot
from app.integrations.google_sheets import get_sheets_service, get_workbook_id
from app.services.analytics import build_analytics_precomputation
from app.services.catalog import (
    OPERATIONAL_HOOKS_TABS,
    build_catalog_from_sheets,
    enrich_catalog_valuation,
    legacy_registry_records,
    normalise as normalise_catalog_name,
    parse_registry_rows,
)
from app.services.catalog_audit import audit_catalog
from app.data.parser import normalise_header, rows_to_records
from app.services.sales import (
    SHEET_RANGES,
    build_customer_transactions,
    build_sales_transactions,
    build_sales_workspace,
)
from app.services.suppliers import build_supplier_dataset


INCOMING_LOG_COLUMNS = "A1:I"

INVENTORY_HEADER_GROUPS = (
    ("Shade / Variant", "Shade", "Shade No"),
    ("Barcode ID",),
    ("Hook Stock",),
    ("UpIND",),
    ("UpPACK",),
    ("Bhiwandi",),
    ("Cash Price",),
    ("GPay Price",),
    ("Alerts",),
)


class _SheetsReader:
    def __init__(self) -> None:
        self.service = get_sheets_service()
        self.request_counts: Counter[str] = Counter()
        self._spreadsheet_ids: dict[str, str] = {}

    def spreadsheet_id(self, workbook: str) -> str:
        if workbook not in self._spreadsheet_ids:
            self._spreadsheet_ids[workbook] = get_workbook_id(workbook)
        return self._spreadsheet_ids[workbook]

    def sheet_names(self, workbook: str) -> list[str]:
        self.request_counts[f"{workbook}.metadata"] += 1
        response = (
            self.service.spreadsheets()
            .get(
                spreadsheetId=self.spreadsheet_id(workbook),
                fields="sheets.properties.title",
            )
            .execute()
        )
        return [
            sheet["properties"]["title"]
            for sheet in response.get("sheets", [])
        ]

    def batch_get(
        self,
        workbook: str,
        ranges: list[str],
    ) -> list[list[list[Any]]]:
        if not ranges:
            return []

        self.request_counts[f"{workbook}.batch_get"] += 1
        response = (
            self.service.spreadsheets()
            .values()
            .batchGet(
                spreadsheetId=self.spreadsheet_id(workbook),
                ranges=ranges,
                majorDimension="ROWS",
                valueRenderOption="FORMATTED_VALUE",
            )
            .execute()
        )
        value_ranges = response.get("valueRanges", [])

        if len(value_ranges) != len(ranges):
            raise ValueError(
                f"{workbook} batchGet returned {len(value_ranges)} "
                f"ranges for {len(ranges)} requested ranges."
            )

        return [
            value_range.get("values", [])
            for value_range in value_ranges
        ]


def _quoted_range(tab_name: str, columns: str) -> str:
    escaped_name = tab_name.replace("'", "''")
    return f"'{escaped_name}'!{columns}"


def _column_name(index: int) -> str:
    name = ""
    while index >= 0:
        index, remainder = divmod(index, 26)
        name = chr(ord("A") + remainder) + name
        index -= 1
    return name


def _load_dewdrop_original_numbers(
    reader: _SheetsReader,
    registry: list[dict[str, Any]],
) -> dict[str, Any]:
    has_dewdrop = any(
        normalise_catalog_name(entry["item"]) == "dewdrop"
        or normalise_catalog_name(entry["tab_name"]) == "dewdrop"
        for entry in registry
    )
    if not has_dewdrop:
        return {"available": False, "values": [], "warning": None}

    try:
        sheet_names = reader.sheet_names("godown")
        tab_name = next(
            (
                name for name in sheet_names
                if normalise_catalog_name(name) == "dewdrop"
            ),
            None,
        )
        if tab_name is None:
            return {
                "available": False,
                "values": [],
                "warning": "Godown Dewdrop tab is unavailable.",
            }

        shade_rows, original_rows = reader.batch_get(
            "godown",
            [
                _quoted_range(tab_name, "A2:A"),
                _quoted_range(tab_name, "F2:F"),
            ],
        )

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

        if normalise_catalog_name(original_header) != "originalnumbers":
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
        values = []

        for index in range(row_count):
            shade_row = (
                shade_data[index] if index < len(shade_data) else []
            )
            original_row = (
                original_data[index] if index < len(original_data) else []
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

            if shade is not None:
                values.append({
                    "shade": shade,
                    "original_number": original_number,
                })

        return {
            "available": True,
            "values": values,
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


def load_dataset() -> DataSnapshot:
    reader = _SheetsReader()

    hooks_sheet_names = reader.sheet_names("hooks")

    registry_rows = reader.batch_get(
        "hooks",
        [_quoted_range("Registry", "A1:E")],
    )[0]

    (
        registry,
        registry_header_issues,
        registry_invalid_data_types,
    ) = parse_registry_rows(registry_rows)

    available_hooks_tabs = {
        normalise_catalog_name(name): name
        for name in hooks_sheet_names
    }

    tabs_to_read = []
    seen_tab_keys = set()

    operational_tab_keys = {
        normalise_catalog_name(name)
        for name in OPERATIONAL_HOOKS_TABS
    }

    for entry in registry:
        tab_name = entry["tab_name"]
        key = normalise_catalog_name(tab_name)

        if key in seen_tab_keys or key in operational_tab_keys:
            continue

        seen_tab_keys.add(key)

        if key in available_hooks_tabs:
            tabs_to_read.append(available_hooks_tabs[key])

    inventory_header_ranges = [
        _quoted_range(name, "A1:J1")
        for name in tabs_to_read
    ]

    sales_ranges = list(SHEET_RANGES.values())

    incoming_tab = next(
        (
            name for name in hooks_sheet_names
            if normalise_catalog_name(name) == "incominglog"
        ),
        None,
    )

    incoming_ranges = (
        [_quoted_range(incoming_tab, INCOMING_LOG_COLUMNS)]
        if incoming_tab
        else []
    )

    combined_ranges = (
        sales_ranges
        + inventory_header_ranges
        + incoming_ranges
    )

    combined_values = reader.batch_get("hooks", combined_ranges)

    inventory_header_values = combined_values[
        len(sales_ranges):
        len(sales_ranges) + len(inventory_header_ranges)
    ]

    incoming_log: list[dict[str, Any]] = []

    if incoming_tab:
        _, incoming_log = rows_to_records(combined_values[-1])

    sales_values = combined_values[:len(sales_ranges)]
    sales_sheets = dict(zip(SHEET_RANGES, sales_values))
    sales = build_sales_workspace(sales_sheets)

    inventory_headers = {
        name: values[0] if values else []
        for name, values in zip(
            tabs_to_read,
            inventory_header_values,
        )
    }

    inventory_data_ranges = []
    inventory_columns: list[tuple[str, int]] = []

    for tab_name, headers in inventory_headers.items():
        for candidates in INVENTORY_HEADER_GROUPS:
            candidate_keys = {
                normalise_header(candidate)
                for candidate in candidates
            }

            column_index = next(
                (
                    index
                    for index, header in enumerate(headers)
                    if normalise_header(header) in candidate_keys
                ),
                None,
            )

            if column_index is None:
                continue

            inventory_columns.append((tab_name, column_index))
            inventory_data_ranges.append(
                _quoted_range(
                    tab_name,
                    f"{_column_name(column_index)}2:"
                    f"{_column_name(column_index)}",
                )
            )

    inventory_columns_values = reader.batch_get(
        "hooks",
        inventory_data_ranges,
    )

    rows_by_tab: dict[str, list[list[Any]]] = {}

    for tab_name, headers in inventory_headers.items():
        rows_by_tab[tab_name] = [list(headers)]

    for (tab_name, column_index), column_values in zip(
        inventory_columns,
        inventory_columns_values,
    ):
        rows = rows_by_tab[tab_name]

        data_values = [
            row[0] if row else ""
            for row in column_values
        ]

        while len(rows) < len(data_values) + 1:
            rows.append([""] * len(inventory_headers[tab_name]))

        for row_index, value in enumerate(data_values, start=1):
            rows[row_index][column_index] = value

    hooks_tabs: dict[str, dict[str, Any]] = {}

    for tab_name, rows in rows_by_tab.items():
        hooks_tabs[normalise_catalog_name(tab_name)] = {
            "rows": rows,
            "headers": inventory_headers[tab_name],
        }

    supplier_values, mapping_values = reader.batch_get(
        "supplier",
        [
            _quoted_range("Suppliers", "A1:I"),
            _quoted_range("Supplier Article Map", "A1:H"),
        ],
    )

    suppliers = build_supplier_dataset(
        supplier_values,
        mapping_values,
    )

    original_data = _load_dewdrop_original_numbers(reader, registry)

    catalog = build_catalog_from_sheets(
        registry=registry,
        header_issues=registry_header_issues,
        invalid_data_types=registry_invalid_data_types,
        hooks_tabs=hooks_tabs,
        original_data=original_data,
        hooks_sheet_names=hooks_sheet_names,
    )

    # Precompute valuation and audit from data already loaded above.
    # This does not make any additional Google Sheets requests.
    valued_catalog = enrich_catalog_valuation(
        catalog,
        sales["records"]["Profit"],
    )

    catalog_audit = audit_catalog(valued_catalog)
    transactions = build_sales_transactions(sales)
    derived_sales = {
        "transactions": transactions,
        "customer_transactions": build_customer_transactions(
            sales,
            transactions,
        ),
        "analytics": build_analytics_precomputation(
            sales,
            catalog["products"],
        ),
    }

    request_counts = dict(reader.request_counts)

    return DataSnapshot(
        catalog=catalog,
        valued_catalog=valued_catalog,
        catalog_audit=catalog_audit,
        derived_sales=derived_sales,
        sales=sales,
        suppliers=suppliers,
        registry=legacy_registry_records(registry),
        incoming_log=incoming_log,
        loaded_at=datetime.now(timezone.utc),
        request_count=sum(request_counts.values()),
        request_counts=request_counts,
    )