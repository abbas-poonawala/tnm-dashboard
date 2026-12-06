import re
from collections import Counter, defaultdict
from decimal import Decimal
from typing import Any

from app.data.parser import (
    is_blank,
    normalise_item,
    normalise_shade,
    parse_decimal,
)


OPERATIONAL_HOOKS_TABS = {
    "bill", "dashboard", "customers", "alternate shades", "profit",
    "misc sales", "bills", "billitems", "bill check", "skipped bills",
    "pending ops", "pointsconfig", "loft fallback log", "restock log",
    "incoming log", "registry", "restock requests",
}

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

        if packet_value is not None:
            packet_is_valid = (
                packet_size is not None
                and packet_size > 0
                and float(packet_size).is_integer()
            )

            if not packet_is_valid:
                invalid_data_types.append({
                    "tab_name": str(tab_name).strip(),
                    "row": row_number,
                    "field": "packet_size",
                    "value": packet_value,
                    "issue": (
                        "Packet Size must be a positive whole number."
                    ),
                })
                packet_size = None
            else:
                packet_size = int(packet_size)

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

                # User-approved rule: blank or unavailable stock is zero.
                if field in STOCK_FIELDS and value is None:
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


def _money_string(value: Decimal | None) -> str | None:
    if value is None:
        return None

    return str(value.quantize(Decimal("0.01")))


PROFIT_SOURCE_FIELDS = {
    "cost_price": "costprice",
    "cash_selling_price": "cashsellingprice",
    "gpay_selling_price": "gpaysellingprice",
    "cash_packet_price": "cashpacketprice",
    "gpay_packet_price": "gpaypacketprice",
    "cash_profit": "cashprofit",
    "gpay_profit": "gpayprofit",
    "cash_packet_profit": "cashpacketprofit",
    "gpay_packet_profit": "gpaypacketprofit",
}


def enrich_catalog_valuation(
    catalog: dict[str, Any],
    profit_rows: list[dict[str, Any]],
) -> dict[str, Any]:
    """Join current Profit references and value registered stock."""
    products_source = catalog.get("products", [])
    catalogue_counts = Counter(
        (
            normalise_item(product.get("item")),
            normalise_shade(product.get("shade")),
        )
        for product in products_source
    )
    profit_by_key: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    unmatched_profit_records = []
    invalid_cost_values = []
    invalid_profit_values = []

    for row in profit_rows:
        key = (
            normalise_item(row.get("item")),
            normalise_shade(row.get("shadevariant")),
        )
        row_info = {
            "item": str(row.get("item") or "").strip() or None,
            "shade": str(row.get("shadevariant") or "").strip() or None,
            "source_row": row.get("_row"),
        }
        if not all(key):
            unmatched_profit_records.append({
                **row_info,
                "reason": "missing_item_or_shade",
            })
        else:
            profit_by_key[key].append(row)

        for field, source_field in PROFIT_SOURCE_FIELDS.items():
            raw_value = row.get(source_field)
            if is_blank(raw_value) or parse_decimal(raw_value) is not None:
                continue
            issue = {**row_info, "field": field}
            if field == "cost_price":
                invalid_cost_values.append(issue)
            else:
                invalid_profit_values.append(issue)

    for key, rows in profit_by_key.items():
        if key not in catalogue_counts:
            unmatched_profit_records.extend(
                {
                    "item": str(row.get("item") or "").strip() or None,
                    "shade": str(row.get("shadevariant") or "").strip() or None,
                    "source_row": row.get("_row"),
                    "reason": "not_in_registered_catalogue",
                }
                for row in rows
            )

    ambiguous_keys = {
        key
        for key, rows in profit_by_key.items()
        if key in catalogue_counts
        and (len(rows) > 1 or catalogue_counts[key] > 1)
    }
    ambiguous_profit_matches = [
        {
            "item": str(rows[0].get("item") or "").strip(),
            "shade": str(rows[0].get("shadevariant") or "").strip(),
            "profit_source_rows": [
                row.get("_row") for row in rows
            ],
            "catalogue_records": catalogue_counts[key],
        }
        for key, rows in profit_by_key.items()
        if key in ambiguous_keys
    ]

    products = []

    for source in products_source:
        product = dict(source)
        key = (
            normalise_item(product.get("item")),
            normalise_shade(product.get("shade")),
        )
        matches = profit_by_key.get(key, [])
        reference_status = (
            "ambiguous"
            if key in ambiguous_keys
            else "matched"
            if len(matches) == 1
            else "missing"
        )
        reference = matches[0] if reference_status == "matched" else None
        raw_cost = reference.get("costprice") if reference else None
        cost = parse_decimal(raw_cost)
        if reference_status == "ambiguous":
            cost_status = "ambiguous"
        elif reference is None or is_blank(raw_cost):
            cost_status = "missing"
        elif cost is None:
            cost_status = "invalid"
        else:
            cost_status = "available"

        product["cost_price"] = str(cost) if cost_status == "available" else None
        product["cost_data_status"] = cost_status
        product["cost_price_source"] = (
            "Profit" if cost_status == "available" else None
        )

        source_values = None
        effective_prices = None
        fallback_flags = {
            "gpay_selling_price_fallback": False,
            "gpay_packet_price_fallback": False,
        }
        if reference is not None:
            source_values = {
                field: (
                    None if is_blank(reference.get(source_field))
                    else str(reference[source_field])
                )
                for field, source_field in PROFIT_SOURCE_FIELDS.items()
            }
            cash_unit = parse_decimal(reference.get("cashsellingprice"))
            raw_gpay_unit = reference.get("gpaysellingprice")
            gpay_unit = (
                cash_unit
                if is_blank(raw_gpay_unit)
                else parse_decimal(raw_gpay_unit)
            )
            cash_packet = parse_decimal(reference.get("cashpacketprice"))
            raw_gpay_packet = reference.get("gpaypacketprice")
            gpay_packet = (
                cash_packet
                if is_blank(raw_gpay_packet)
                else parse_decimal(raw_gpay_packet)
            )
            fallback_flags = {
                "gpay_selling_price_fallback": is_blank(raw_gpay_unit),
                "gpay_packet_price_fallback": is_blank(raw_gpay_packet),
            }
            effective_prices = {
                "cash_unit_price": _money_string(cash_unit),
                "gpay_unit_price": _money_string(gpay_unit),
                "cash_packet_price": _money_string(cash_packet),
                "gpay_packet_price": _money_string(gpay_packet),
            }

        product["profit_reference"] = {
            "status": reference_status,
            "source_row": reference.get("_row") if reference else None,
            "source_rows": (
                [row.get("_row") for row in matches]
                if reference_status == "ambiguous"
                else []
            ),
            "source_values": source_values,
            "effective_prices": effective_prices,
            **fallback_flags,
        }

        # Blank or unavailable stock values count as zero.
        hook = product.get("hook_stock") or 0
        upind = product.get("upind") or 0
        uppack = product.get("uppack") or 0
        bhiwandi = product.get("hook_bhiwandi") or 0
        packet_size = product.get("packet_size")
        loose_units = hook + upind
        packet_count = uppack + bhiwandi

        if packet_size is None and packet_count:
            total_units = None
        else:
            total_units = loose_units + packet_count * (packet_size or 0)
        product["total_stock_units"] = total_units
        product["stock_value_at_cost"] = (
            _money_string(Decimal(str(total_units)) * cost)
            if total_units is not None and cost_status == "available"
            else None
        )

        prices = effective_prices or {}
        product["stock_value_at_cash_retail"] = _retail_value(
            loose_units,
            packet_count,
            parse_decimal(prices.get("cash_unit_price")),
            parse_decimal(prices.get("cash_packet_price")),
        )
        product["stock_value_at_gpay_retail"] = _retail_value(
            loose_units,
            packet_count,
            parse_decimal(prices.get("gpay_unit_price")),
            parse_decimal(prices.get("gpay_packet_price")),
        )
        products.append(product)

    valuation_issues = {
        "missing_cost_matches": [
            {
                "item": product.get("item"),
                "shade": product.get("shade"),
                "reason": product["cost_data_status"],
            }
            for product in products
            if product["cost_data_status"] != "available"
        ],
        "ambiguous_profit_matches": ambiguous_profit_matches,
        "invalid_cost_values": invalid_cost_values,
        "invalid_profit_values": invalid_profit_values,
        "unmatched_profit_records": unmatched_profit_records,
    }
    valuation_summary = _valuation_summary(
        products,
        unmatched_profit_records,
        ambiguous_profit_matches,
    )

    return {
        **catalog,
        "products": products,
        "valuation_issues": valuation_issues,
        "valuation_summary": valuation_summary,
    }


def _retail_value(
    loose_units: int | float,
    packet_count: int | float,
    unit_price: Decimal | None,
    packet_price: Decimal | None,
) -> str | None:
    if loose_units > 0 and unit_price is None:
        return None
    if packet_count > 0 and packet_price is None:
        return None
    value = (
        Decimal(str(loose_units)) * (unit_price or Decimal("0"))
        + Decimal(str(packet_count)) * (packet_price or Decimal("0"))
    )
    return _money_string(value)


def _quantity_number(value: Decimal) -> int | float:
    return int(value) if value == value.to_integral_value() else float(value)


def _valuation_summary(
    products: list[dict[str, Any]],
    unmatched_profit_records: list[dict[str, Any]],
    ambiguous_profit_matches: list[dict[str, Any]],
) -> dict[str, Any]:
    product_count = len(products)

    def known_sum(field: str) -> Decimal:
        return sum(
            (
                Decimal(str(product[field]))
                for product in products
                if product.get(field) is not None
            ),
            Decimal("0"),
        )

    def complete_sum(field: str) -> str | None:
        if any(product.get(field) is None for product in products):
            return None
        return _money_string(known_sum(field))

    def coverage(field: str) -> tuple[int, int]:
        available = sum(product.get(field) is not None for product in products)
        return available, product_count - available

    def coverage_percent(available: int) -> str | None:
        if not product_count:
            return None
        return str(
            (Decimal(available) * Decimal("100") / Decimal(product_count))
            .quantize(Decimal("0.01"))
        )

    cost_available, cost_missing = coverage("cost_price")
    stock_available, stock_missing = coverage("total_stock_units")
    cost_value_available, cost_value_missing = coverage("stock_value_at_cost")
    cash_available, cash_missing = coverage("stock_value_at_cash_retail")
    gpay_available, gpay_missing = coverage("stock_value_at_gpay_retail")
    total_units = known_sum("total_stock_units")

    return {
        "product_count": product_count,
        "hook_stock_units": _quantity_number(known_sum("hook_stock")),
        "zero_hook_stock_records": sum(
            product.get("hook_stock") == 0 for product in products
        ),
        "alert_records": sum(bool(str(product.get("alerts") or "").strip()) for product in products),
        "total_stock_units": (
            _quantity_number(total_units) if stock_missing == 0 else None
        ),
        "known_total_stock_units": _quantity_number(total_units),
        "unknown_stock_records": stock_missing,
        "stock_value_at_cost": complete_sum("stock_value_at_cost"),
        "known_stock_value_at_cost": _money_string(known_sum("stock_value_at_cost")),
        "cost_valued_records": cost_value_available,
        "unvalued_stock_records": cost_value_missing,
        "cost_price_available_count": cost_available,
        "missing_cost_price_count": cost_missing,
        "cost_price_coverage_percent": coverage_percent(cost_available),
        "stock_value_at_cash_retail": complete_sum("stock_value_at_cash_retail"),
        "known_stock_value_at_cash_retail": _money_string(known_sum("stock_value_at_cash_retail")),
        "cash_retail_valued_records": cash_available,
        "cash_retail_unvalued_records": cash_missing,
        "stock_value_at_gpay_retail": complete_sum("stock_value_at_gpay_retail"),
        "known_stock_value_at_gpay_retail": _money_string(known_sum("stock_value_at_gpay_retail")),
        "gpay_retail_valued_records": gpay_available,
        "gpay_retail_unvalued_records": gpay_missing,
        "missing_packet_size_count": sum(
            product.get("packet_size") is None for product in products
        ),
        "unmatched_profit_record_count": len(unmatched_profit_records),
        "ambiguous_profit_match_count": len(ambiguous_profit_matches),
    }


def build_catalog() -> dict:
    from app.data.cache import get_data_cache

    return get_data_cache().get().catalog