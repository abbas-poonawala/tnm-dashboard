from collections import defaultdict
from decimal import Decimal
from typing import Any

from app.data.parser import (
    is_blank,
    normalise_header,
    normalise_item,
    normalise_shade,
    parse_decimal,
)

ZERO = Decimal("0")

SUPPLIER_HEADERS = (
    "Supplier Name",
    "Contact Person",
    "WhatsApp Number",
    "City",
    "Typical Lead Time (Days)",
    "Minimum Order Value",
    "Delivery Terms",
    "Status",
    "Notes",
)

MAPPING_HEADERS = (
    "Category",
    "Sub Category",
    "Article Name",
    "Shade / Variants",
    "Supplier Name",
    "Priority",
    "Supplier Name",
    "Priority",
)


def _validate_headers(
    values: list[list[Any]],
    expected: tuple[str, ...],
    sheet_name: str,
) -> list[str]:
    if not values:
        raise ValueError(f"{sheet_name} sheet is empty.")

    headers = [str(value or "").strip() for value in values[0]]
    expected_normalised = [normalise_header(value) for value in expected]

    if len(headers) < len(expected):
        raise ValueError(
            f"{sheet_name} is missing one or more required columns."
        )

    actual_normalised = [
        normalise_header(value)
        for value in headers[:len(expected)]
    ]

    if actual_normalised != expected_normalised:
        raise ValueError(
            f"{sheet_name} headers do not match the confirmed schema."
        )

    return headers


def _cell(row: list[Any], index: int) -> Any:
    if index >= len(row):
        return ""
    value = row[index]
    return "" if is_blank(value) else value


def _numeric_cell(
    row: list[Any],
    index: int,
    *,
    sheet_name: str,
    row_number: int,
    field: str,
    issues: list[dict[str, Any]],
    blank_as_zero: bool,
) -> Decimal | None:
    raw = _cell(row, index)
    if is_blank(raw):
        if blank_as_zero:
            return ZERO
        issues.append({
            "type": "missing_supplier_priority",
            "source_sheet": sheet_name,
            "source_row": row_number,
            "field": field,
            "message": "What priority?",
        })
        return ZERO

    value = parse_decimal(raw)
    if value is None:
        issues.append({
            "type": "invalid_numeric_value",
            "source_sheet": sheet_name,
            "source_row": row_number,
            "field": field,
            "value": str(raw),
        })

    return value


def build_supplier_dataset(
    supplier_values: list[list[Any]],
    mapping_values: list[list[Any]],
) -> dict[str, Any]:
    _validate_headers(supplier_values, SUPPLIER_HEADERS, "Suppliers")
    _validate_headers(
        mapping_values,
        MAPPING_HEADERS,
        "Supplier Article Map",
    )

    issues: list[dict[str, Any]] = []
    suppliers = []

    for row_number, row in enumerate(supplier_values[1:], start=2):
        if not any(not is_blank(value) for value in row):
            continue

        lead_time = _numeric_cell(
            row,
            4,
            sheet_name="Suppliers",
            row_number=row_number,
            field="typical_lead_time_days",
            issues=issues,
            blank_as_zero=True,
        )
        minimum_order = _numeric_cell(
            row,
            5,
            sheet_name="Suppliers",
            row_number=row_number,
            field="minimum_order_value",
            issues=issues,
            blank_as_zero=True,
        )

        suppliers.append({
            "sheet_row": row_number,
            "supplier_name": _cell(row, 0),
            "contact_person": _cell(row, 1),
            "whatsapp_number": _cell(row, 2),
            "city": _cell(row, 3),
            "typical_lead_time_days": lead_time,
            "minimum_order_value": minimum_order,
            "delivery_terms": _cell(row, 6),
            "status": _cell(row, 7),
            "notes": _cell(row, 8),
        })

    mappings = []
    key_groups: dict[tuple[str, str, str, str], list[int]] = defaultdict(list)

    for row_number, row in enumerate(mapping_values[1:], start=2):
        if not any(not is_blank(value) for value in row):
            continue

        category = _cell(row, 0)
        sub_category = _cell(row, 1)
        article_name = _cell(row, 2)
        shade = _cell(row, 3)
        candidates = []

        for name_index, priority_index, slot in (
            (4, 5, "primary"),
            (6, 7, "secondary"),
        ):
            supplier_name = _cell(row, name_index)
            if is_blank(supplier_name):
                if not is_blank(_cell(row, priority_index)):
                    issues.append({
                        "type": "priority_without_supplier",
                        "source_sheet": "Supplier Article Map",
                        "source_row": row_number,
                        "field": f"{slot}_priority",
                    })
                continue

            priority = _numeric_cell(
                row,
                priority_index,
                sheet_name="Supplier Article Map",
                row_number=row_number,
                field=f"{slot}_priority",
                issues=issues,
                blank_as_zero=False,
            )
            candidates.append({
                "slot": slot,
                "supplier_name": supplier_name,
                "priority": priority,
                "priority_missing": is_blank(_cell(row, priority_index)),
            })

        key = (
            normalise_item(category),
            normalise_item(sub_category),
            normalise_item(article_name),
            normalise_shade(shade),
        )
        key_groups[key].append(len(mappings))
        mappings.append({
            "sheet_row": row_number,
            "category": category,
            "sub_category": sub_category,
            "article_name": article_name,
            "shade_variants": shade,
            "candidates": candidates,
            "selected_supplier": None,
            "duplicate": False,
        })

    for key, indexes in key_groups.items():
        if len(indexes) > 1:
            affected_rows = [mappings[index]["sheet_row"] for index in indexes]
            issues.append({
                "type": "duplicate_supplier_mapping",
                "source_sheet": "Supplier Article Map",
                "source_rows": affected_rows,
                "key": {
                    "category": mappings[indexes[0]]["category"],
                    "sub_category": mappings[indexes[0]]["sub_category"],
                    "article_name": mappings[indexes[0]]["article_name"],
                    "shade_variants": mappings[indexes[0]]["shade_variants"],
                },
            })
            for index in indexes:
                mappings[index]["duplicate"] = True
            continue

        mapping = mappings[indexes[0]]
        eligible = [
            candidate
            for candidate in mapping["candidates"]
            if not candidate["priority_missing"]
            and candidate["priority"] is not None
        ]

        if not eligible:
            continue

        best_priority = min(candidate["priority"] for candidate in eligible)
        best_candidates = [
            candidate
            for candidate in eligible
            if candidate["priority"] == best_priority
        ]

        if len(best_candidates) > 1:
            issues.append({
                "type": "supplier_priority_tie",
                "source_sheet": "Supplier Article Map",
                "source_row": mapping["sheet_row"],
                "priority": best_priority,
                "supplier_names": [
                    candidate["supplier_name"]
                    for candidate in best_candidates
                ],
            })
            continue

        mapping["selected_supplier"] = best_candidates[0]["supplier_name"]

    return {
        "status": "success",
        "summary": {
            "supplier_count": len(suppliers),
            "article_mapping_count": len(mappings),
            "duplicate_mapping_groups": sum(
                issue["type"] == "duplicate_supplier_mapping"
                for issue in issues
            ),
            "issue_count": len(issues),
        },
        "suppliers": suppliers,
        "article_mappings": mappings,
        "issues": issues,
    }


def get_supplier_data() -> dict[str, Any]:
    from app.data.cache import get_data_cache

    return get_data_cache().get().suppliers
