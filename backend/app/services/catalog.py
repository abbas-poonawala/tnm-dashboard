import re
from typing import Any

from decimal import Decimal

from app.data.parser import normalise_item, normalise_shade, parse_decimal

OPERATIONAL_HOOKS_TABS = {
    "bill", "dashboard", "customers", "alternate shades", "profit",
    "misc sales", "bills", "billitems", "bill check", "skipped bills",
    "pending ops", "pointsconfig", "loft fallback log", "restock log",
    "incoming log", "registry", "restock requests",
}

# only currently active inventory and pricing fields.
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


def escaped_tab_range(
    tab_name: str,
    start_row: int,
    end_col: str = "J",
) -> str:
    safe_name = tab_name.replace("'", "''")
    return f"'{safe_name}'!A{start_row}:{end_col}"


def parse_registry_rows(
    registry_rows: list[list[Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    if not registry_rows:
        raise ValueError("The Hooks Registry sheet is empty")

    headers = registry_rows[0]
    category_index = find_header(headers, "Category")
    sub_category_index = find_header(
        headers,
        "Sub Category",
        "Subcategory",
    )
    item_index = find_header(headers, "Item")
    tab_index = find_header(headers, "Tab Name")
    packet_index = find_header(headers, "Packet Size")

    required_headers = {
        "Category": category_index,
        "Sub Category": sub_category_index,
        "Item": item_index,
        "Tab Name": tab_index,
    }
    missing_headers = [
        name for name, index in required_headers.items()
        if index is None
    ]

    if missing_headers:
        raise ValueError(
            "Registry is missing required columns: "
            + ", ".join(missing_headers)
        )

    header_issues = []
    invalid_data_types = []

    if packet_index is None:
        header_issues.append({
            "tab_name": "Registry",
            "header": "Packet Size",
            "issue": "Packet Size header is missing.",
        })

    normalised_headers = [
        normalise(value)
        for value in headers
        if normalise(value)
    ]
    if len(normalised_headers) != len(set(normalised_headers)):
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
            "_packet_size_raw": packet_value,
        })

    return registry, header_issues, invalid_data_types


def legacy_registry_records(
    registry: list[dict[str, Any]],
) -> list[dict[str, str]]:
    return [
        {
            "item": entry["item"],
            "tab_name": entry["tab_name"],
            "packet_size": (
                str(entry["_packet_size_raw"]).strip()
                if entry["_packet_size_raw"] is not None
                else ""
            ),
        }
        for entry in registry
    ]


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


def build_catalog_from_sheets(
    registry: list[dict[str, Any]],
    header_issues: list[dict[str, Any]],
    invalid_data_types: list[dict[str, Any]],
    hooks_tabs: dict[str, dict[str, Any]],
    original_data: dict[str, Any],
    hooks_sheet_names: list[str],
) -> dict:
    dewdrop_warnings = []

    tab_names = [entry["tab_name"] for entry in registry]

    original_number_map = _get_original_number_map(original_data)
    original_numbers_available = original_data.get("available", False)
    if original_data.get("warning"):
        dewdrop_warnings.append(original_data["warning"])

    if any(
        normalise(entry["item"]) == "dewdrop"
        or normalise(entry["tab_name"]) == "dewdrop"
        for entry in registry
    ):
        if not original_numbers_available and not dewdrop_warnings:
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
    registered_keys = {normalise(name) for name in tab_names}

    unregistered_tabs = [
        name
        for name in hooks_sheet_names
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



def enrich_catalog_valuation(
    catalog: dict[str, Any],
    profit_rows: list[dict[str, Any]],
) -> dict[str, Any]:
    """Attach unambiguous current unit costs and packet-aware stock valuation."""
    costs: dict[tuple[str, str], Any] = {}
    ambiguous: set[tuple[str, str]] = set()
    for row in profit_rows:
        key = (
            normalise_item(row.get("item")),
            normalise_shade(row.get("shadevariant")),
        )
        if key in costs:
            ambiguous.add(key)
        else:
            costs[key] = parse_decimal(row.get("costprice"))

    products = []
    for source in catalog.get("products", []):
        product = dict(source)  # never modify the cached catalogue
        key = (
            normalise_item(product.get("item")),
            normalise_shade(product.get("shade")),
        )
        cost = None if key in ambiguous else costs.get(key)
        product["cost_price"] = str(cost) if cost is not None else None

        # A blank stock cell means zero stock in that location.
        hook, upind, uppack, bhiwandi = (
            0 if value is None else value
            for value in (
                product.get("hook_stock"),
                product.get("upind"),
                product.get("uppack"),
                product.get("hook_bhiwandi"),
            )
        )
        packet_size = product.get("packet_size")
        if packet_size is None and (uppack or bhiwandi):
            # Packet stock exists but its size is unknown: do not guess.
            total_units = None
        else:
            total_units = hook + upind + (packet_size or 0) * (uppack + bhiwandi)

        product["total_stock_units"] = total_units
        product["stock_value_at_cost"] = (
            str(
                (Decimal(str(total_units)) * cost).quantize(Decimal("0.01"))
            )
            if total_units is not None and cost is not None
            else None
        )
        products.append(product)
    return {**catalog, "products": products}


def build_catalog() -> dict:
    from app.data.cache import get_data_cache

    return get_data_cache().get().catalog
