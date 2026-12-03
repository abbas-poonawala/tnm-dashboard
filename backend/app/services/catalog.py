
import re
from typing import Any

from app.integrations.google_sheets import (
    get_dewdrop_original_numbers,
    get_sheets_service,
    get_workbook_id,
    get_workbook_metadata,
)


OPERATIONAL_HOOKS_TABS = {
    "bill", "dashboard", "customers", "alternate shades", "profit",
    "misc sales", "bills", "billitems", "bill check", "skipped bills",
    "pending ops", "pointsconfig", "loft fallback log", "restock log",
    "incoming log", "registry", "restock requests",
}

# Only currently active inventory and pricing fields.
STOCK_FIELDS = {
    "hook_stock": ("Hook Stock",),
    "upind": ("UpIND",),
    "uppack": ("UpPACK",),
    "hook_bhiwandi": ("Bhiwandi",),
}

NUMERIC_FIELDS = {
    "cash_price": ("Cash Price",),
    "gpay_price": ("GPay Price",),
    **STOCK_FIELDS,
}


def normalise(value: Any) -> str:
    """Normalise names for matching tabs and headers."""
    return re.sub(r"[^a-z0-9]", "", str(value or "").casefold())


def shade_key(value: Any) -> str:
    """Match shade identifiers without removing punctuation or suffixes."""
    return str(value or "").strip().casefold()


def number_or_none(value: Any) -> float | int | None:
    if value is None or str(value).strip() == "":
        return None

    cleaned = str(value).replace(",", "").strip()

    try:
        number = float(cleaned)
        return int(number) if number.is_integer() else number
    except (ValueError, TypeError):
        return None


def find_header(headers: list, *candidates: str) -> int | None:
    wanted = {normalise(candidate) for candidate in candidates}

    for index, header in enumerate(headers):
        if normalise(header) in wanted:
            return index

    return None


def cell(row: list, index: int | None) -> Any:
    if index is None or index >= len(row):
        return None

    value = row[index]
    return value if str(value).strip() else None


def read_ranges(workbook: str, ranges: list[str]) -> list[list]:
    if not ranges:
        return []

    service = get_sheets_service()

    response = (
        service.spreadsheets()
        .values()
        .batchGet(
            spreadsheetId=get_workbook_id(workbook),
            ranges=ranges,
            majorDimension="ROWS",
            valueRenderOption="FORMATTED_VALUE",
        )
        .execute()
    )

    return [
        result.get("values", [])
        for result in response.get("valueRanges", [])
    ]


def escaped_tab_range(
    tab_name: str,
    start_row: int,
    end_col: str = "J",
) -> str:
    safe_name = tab_name.replace("'", "''")
    return f"'{safe_name}'!A{start_row}:{end_col}"


def read_item_workbook(workbook: str, tab_names: list[str]) -> dict:
    """Read registered item tabs in one batch."""
    metadata = get_workbook_metadata(workbook)

    available = {
        normalise(name): name
        for name in metadata["sheets"]
    }

    matched_tabs = []
    ranges = []

    for requested_name in tab_names:
        actual_name = available.get(normalise(requested_name))

        if actual_name is None:
            continue

        matched_tabs.append(actual_name)
        ranges.append(escaped_tab_range(actual_name, 1))

    results = read_ranges(workbook, ranges)

    return {
        normalise(name): {
            "tab_name": name,
            "rows": rows,
        }
        for name, rows in zip(matched_tabs, results)
    }


def _get_original_number_map(original_data: dict) -> dict:
    """
    Map exact operational shade identifiers to original identifiers.
    Original numbers are kept as strings, never converted to numbers.
    """
    result = {}

    for entry in original_data.get("values", []):
        if not isinstance(entry, dict):
            continue

        shade = entry.get("shade")
        original_number = entry.get("original_number")

        if shade is None or original_number is None:
            continue

        key = shade_key(shade)
        original_value = str(original_number).strip()

        if key and original_value:
            result[key] = original_value

    return result


def build_catalog() -> dict:
    # 1. Read the complete Hooks Registry.
    # Registry columns: Category, Sub Category, Item, Tab Name, Packet Size.
    registry_values = read_ranges("hooks", ["'Registry'!A1:E"])
    registry_rows = registry_values[0] if registry_values else []

    if not registry_rows:
        raise ValueError("The Hooks Registry sheet is empty")

    registry_headers = registry_rows[0]

    category_index = find_header(registry_headers, "Category")
    sub_category_index = find_header(
        registry_headers,
        "Sub Category",
        "Subcategory",
    )
    item_index = find_header(registry_headers, "Item")
    tab_index = find_header(registry_headers, "Tab Name")
    packet_index = find_header(registry_headers, "Packet Size")

    header_issues = []
    invalid_data_types = []
    dewdrop_warnings = []

    required_registry_headers = {
        "Category": category_index,
        "Sub Category": sub_category_index,
        "Item": item_index,
        "Tab Name": tab_index,
    }

    missing_registry_headers = [
        header
        for header, index in required_registry_headers.items()
        if index is None
    ]

    if missing_registry_headers:
        raise ValueError(
            "Registry is missing required columns: "
            + ", ".join(missing_registry_headers)
        )

    if packet_index is None:
        header_issues.append({
            "tab_name": "Registry",
            "header": "Packet Size",
            "issue": "Packet Size header is missing.",
        })

    normalised_registry_headers = [
        normalise(value)
        for value in registry_headers
        if normalise(value)
    ]

    if len(normalised_registry_headers) != len(set(normalised_registry_headers)):
        header_issues.append({
            "tab_name": "Registry",
            "issue": "Duplicate header.",
        })

    registry = []

    for row_number, row in enumerate(registry_rows[1:], start=2):
        category = cell(row, category_index)
        sub_category = cell(row, sub_category_index)
        item = cell(row, item_index)
        tab_name = cell(row, tab_index)

        if not item or not tab_name:
            continue

        packet_value = cell(row, packet_index)
        packet_size = number_or_none(packet_value)

        if packet_value is not None and packet_size is None:
            invalid_data_types.append({
                "tab_name": str(tab_name).strip(),
                "row": row_number,
                "field": "packet_size",
                "value": packet_value,
            })

        registry.append({
            "category": str(category).strip() if category is not None else None,
            "sub_category": (
                str(sub_category).strip()
                if sub_category is not None
                else None
            ),
            "item": str(item).strip(),
            "tab_name": str(tab_name).strip(),
            "packet_size": packet_size,
        })

    # 2. Read registered Hooks tabs only.
    tab_names = [entry["tab_name"] for entry in registry]
    hooks_tabs = read_item_workbook("hooks", tab_names)

    # 3. Retrieve Dewdrop original shade numbers separately.
    original_number_map = {}
    original_numbers_available = False

    if any(
        normalise(entry["item"]) == "dewdrop"
        or normalise(entry["tab_name"]) == "dewdrop"
        for entry in registry
    ):
        try:
            original_data = get_dewdrop_original_numbers()
            original_number_map = _get_original_number_map(original_data)
            original_numbers_available = original_data.get("available", False)

            if original_data.get("warning"):
                dewdrop_warnings.append(original_data["warning"])

        except Exception:
            import logging
            logging.exception("Dewdrop original-number lookup failed")

            dewdrop_warnings.append(
                "Could not retrieve Dewdrop original shade numbers."
            )

    products = []
    missing_hooks_tabs = []

    # 4. Process product records from Hooks.
    for entry in registry:
        key = normalise(entry["tab_name"])
        hooks_data = hooks_tabs.get(key)

        if not hooks_data:
            missing_hooks_tabs.append(entry["tab_name"])
            continue

        hooks_rows = hooks_data["rows"]

        if not hooks_rows:
            header_issues.append({
                "tab_name": entry["tab_name"],
                "issue": "Hooks tab has no header row.",
            })
            continue

        hooks_headers = hooks_rows[0]

        shade_col = find_header(
            hooks_headers,
            "Shade / Variant",
            "Shade",
            "Shade No",
        )

        barcode_col = find_header(hooks_headers, "Barcode ID")
        cash_price_col = find_header(hooks_headers, "Cash Price")
        gpay_price_col = find_header(hooks_headers, "GPay Price")
        alerts_col = find_header(hooks_headers, "Alerts")

        stock_columns = {
            field: find_header(hooks_headers, *candidates)
            for field, candidates in STOCK_FIELDS.items()
        }

        # Validate duplicate and blank headers.
        last_header_index = max(
            (
                index for index, value in enumerate(hooks_headers)
                if str(value).strip()
            ),
            default=-1,
        )

        for index, value in enumerate(
            hooks_headers[:last_header_index + 1]
        ):
            if not str(value).strip():
                header_issues.append({
                    "tab_name": entry["tab_name"],
                    "column": index + 1,
                    "issue": "Blank header within the used header range.",
                })

        normalised_headers = {}

        for index, value in enumerate(hooks_headers):
            header_key = normalise(value)

            if not header_key:
                continue

            if header_key in normalised_headers:
                header_issues.append({
                    "tab_name": entry["tab_name"],
                    "header": value,
                    "issue": "Duplicate header.",
                })
            else:
                normalised_headers[header_key] = index

        required_headers = {
            "Shade / Variant": shade_col,
            "Hook Stock": stock_columns["hook_stock"],
            "Cash Price": cash_price_col,
        }

        for header, index in required_headers.items():
            if index is None:
                header_issues.append({
                    "tab_name": entry["tab_name"],
                    "header": header,
                    "issue": "Required Hooks header is missing.",
                })

        if shade_col is None:
            continue

        is_dewdrop = (
            normalise(entry["tab_name"]) == "dewdrop"
            or normalise(entry["item"]) == "dewdrop"
        )

        for row in hooks_rows[1:]:
            shade = cell(row, shade_col)

            if shade is None:
                continue

            values = {}

            for field, candidates in NUMERIC_FIELDS.items():
                if field in STOCK_FIELDS:
                    column = stock_columns[field]
                else:
                    column = find_header(hooks_headers, *candidates)

                raw_value = cell(row, column)
                value = number_or_none(raw_value)

                if raw_value is not None and value is None:
                    invalid_data_types.append({
                        "item": entry["item"],
                        "tab_name": entry["tab_name"],
                        "shade": str(shade).strip(),
                        "field": field,
                        "value": raw_value,
                    })

                # Blank values in valid stock columns mean zero.
                if field in STOCK_FIELDS and column is not None:
                    if raw_value is None:
                        value = 0

                values[field] = value

            # GPay falls back to Cash Price.
            gpay_fallback = values["gpay_price"] is None

            if gpay_fallback:
                values["gpay_price"] = values["cash_price"]

            original_shade_number = None

            if is_dewdrop and original_numbers_available:
                original_shade_number = original_number_map.get(
                    shade_key(shade)
                )

            products.append({
                "category": entry["category"],
                "sub_category": entry["sub_category"],
                "item": entry["item"],
                "tab_name": entry["tab_name"],
                "packet_size": entry["packet_size"],
                "shade": str(shade).strip(),
                "barcode": cell(row, barcode_col),
                "hook_stock": values["hook_stock"],
                "cash_price": values["cash_price"],
                "gpay_price": values["gpay_price"],
                "gpay_price_fallback": gpay_fallback,
                "alerts": cell(row, alerts_col),
                "upind": values["upind"],
                "uppack": values["uppack"],
                "hook_bhiwandi": values["hook_bhiwandi"],
                "original_shade_number": original_shade_number,
            })

    # 5. Report missing Dewdrop original numbers.
    dewdrop_products = [
        product for product in products
        if normalise(product["item"]) == "dewdrop"
        or normalise(product["tab_name"]) == "dewdrop"
    ]

    missing_original_numbers = sum(
        product["original_shade_number"] is None
        for product in dewdrop_products
    )

    if missing_original_numbers and original_numbers_available:
        dewdrop_warnings.append(
            f"{missing_original_numbers} Dewdrop shade(s) have no "
            "matching original shade number."
        )

    # 6. Identify unregistered Hooks tabs.
    hooks_metadata = get_workbook_metadata("hooks")
    registered_keys = {normalise(name) for name in tab_names}

    unregistered_tabs = [
        name
        for name in hooks_metadata["sheets"]
        if normalise(name) not in registered_keys
        and name.strip().casefold() not in OPERATIONAL_HOOKS_TABS
    ]

    return {
        "status": "success",
        "summary": {
            "registered_items": len(registry),
            "products_found": len(products),
            "missing_hooks_tabs": len(missing_hooks_tabs),
            "unregistered_hooks_tabs": len(unregistered_tabs),
        },
        "issues": {
            "missing_hooks_tabs": missing_hooks_tabs,
            "unregistered_hooks_tabs": unregistered_tabs,
        },
        "header_issues": header_issues,
        "invalid_data_types": invalid_data_types,
        "data_quality_warnings": dewdrop_warnings,
        "products": products,
    }
