from collections import defaultdict
import re


def audit_catalog(catalog: dict) -> dict:
    products = catalog.get("products", [])

    def shade_key(value):
        return str(value or "").strip().casefold()

    def normalise(value):
        return re.sub(r"[^a-z0-9]", "", str(value or "").casefold())

    shade_groups = defaultdict(list)
    barcode_groups = defaultdict(list)

    for product in products:
        identity = (
            str(product.get("item", "")).strip().casefold(),
            shade_key(product.get("shade")),
        )
        shade_groups[identity].append(product)

        barcode = str(product.get("barcode") or "").strip()
        if barcode:
            barcode_groups[barcode.casefold()].append(product)

    duplicate_shades = [
        {
            "item": rows[0]["item"],
            "shade": rows[0]["shade"],
            "records": [
                {
                    "hook_stock": row.get("hook_stock"),
                    "upind": row.get("upind"),
                    "uppack": row.get("uppack"),
                    "hook_bhiwandi": row.get("hook_bhiwandi"),
                }
                for row in rows
            ],
        }
        for rows in shade_groups.values()
        if len(rows) > 1
    ]

    duplicate_barcodes = [
        {
            "barcode": rows[0]["barcode"],
            "products": [
                {
                    "item": row["item"],
                    "shade": row["shade"],
                }
                for row in rows
            ],
        }
        for rows in barcode_groups.values()
        if len(rows) > 1
    ]

    def fields_report(fields):
        return {
            field: {
                "available": sum(
                    row.get(field) is not None for row in products
                ),
                "missing": sum(
                    row.get(field) is None for row in products
                ),
                "zero": sum(
                    row.get(field) == 0 for row in products
                ),
            }
            for field in fields
        }

    dewdrop_products = [
        row for row in products
        if normalise(row.get("tab_name")) == "dewdrop"
        or normalise(row.get("item")) == "dewdrop"
    ]

    dewdrop_missing = [
        {
            "item": row.get("item"),
            "shade": row.get("shade"),
        }
        for row in dewdrop_products
        if row.get("original_shade_number") is None
    ]

    data_quality_warnings = catalog.get(
        "data_quality_warnings", []
    )
    invalid_headers = catalog.get("header_issues", [])
    invalid_data_types = catalog.get("invalid_data_types", [])

    missing_packet_sizes = [
        {
            "item": row.get("item"),
            "shade": row.get("shade"),
        }
        for row in products
        if row.get("packet_size") is None
    ]

    missing_cash_prices = [
        {
            "item": row.get("item"),
            "shade": row.get("shade"),
        }
        for row in products
        if row.get("cash_price") is None
    ]

    missing_hook_stock = [
        {
            "item": row.get("item"),
            "shade": row.get("shade"),
        }
        for row in products
        if row.get("hook_stock") is None
    ]

    valuation_issues = catalog.get("valuation_issues", {})

    missing_cost_matches = valuation_issues.get(
        "missing_cost_matches", []
    )
    ambiguous_profit_matches = valuation_issues.get(
        "ambiguous_profit_matches", []
    )
    invalid_cost_values = valuation_issues.get(
        "invalid_cost_values", []
    )
    invalid_profit_values = valuation_issues.get(
        "invalid_profit_values", []
    )
    unmatched_profit_records = valuation_issues.get(
        "unmatched_profit_records", []
    )
    valuation_summary = catalog.get("valuation_summary", {})
    missing_cash_valuation = [
        {
            "item": row.get("item"),
            "shade": row.get("shade"),
        }
        for row in products
        if row.get("stock_value_at_cash_retail") is None
    ]
    missing_gpay_valuation = [
        {
            "item": row.get("item"),
            "shade": row.get("shade"),
        }
        for row in products
        if row.get("stock_value_at_gpay_retail") is None
    ]
    missing_cost_valuation = [
        {
            "item": row.get("item"),
            "shade": row.get("shade"),
        }
        for row in products
        if row.get("stock_value_at_cost") is None
    ]

    return {
        "status": "complete",
        "summary": {
            "product_records": len(products),
            "duplicate_shade_groups": len(duplicate_shades),
            "duplicate_barcode_groups": len(duplicate_barcodes),
            "missing_cash_prices": len(missing_cash_prices),
            "gpay_price_fallbacks": sum(
                bool(row.get("gpay_price_fallback"))
                for row in products
            ),
            "missing_hook_stock": len(missing_hook_stock),
            "zero_hook_stock": sum(
                row.get("hook_stock") == 0
                for row in products
            ),
            "missing_packet_sizes": len(missing_packet_sizes),
            "invalid_headers": len(invalid_headers),
            "invalid_data_types": len(invalid_data_types),
            "dewdrop_original_numbers_missing": len(dewdrop_missing),
            "missing_cost_matches": len(missing_cost_matches),
            "ambiguous_profit_matches": len(ambiguous_profit_matches),
            "invalid_cost_values": len(invalid_cost_values),
            "invalid_profit_values": len(invalid_profit_values),
            "unmatched_profit_records": len(unmatched_profit_records),
            "missing_cost_valuations": len(missing_cost_valuation),
            "missing_cash_retail_valuations": len(missing_cash_valuation),
            "missing_gpay_retail_valuations": len(missing_gpay_valuation),
        },
        "duplicates": {
            "shades": duplicate_shades,
            "barcodes": duplicate_barcodes,
            "profit_matches": ambiguous_profit_matches,
        },
        "unmatched_profit_records": unmatched_profit_records,
        "missing_fields": {
            "cash_price": missing_cash_prices,
            "hook_stock": missing_hook_stock,
            "packet_size": missing_packet_sizes,
            "cost_price": missing_cost_matches,
        },
        "source_fields": {
            "hooks": fields_report([
                "hook_stock",
                "upind",
                "uppack",
                "hook_bhiwandi",
            ]),
        },
        "valuation": {
            "missing_cost": missing_cost_valuation,
            "missing_cash_retail": missing_cash_valuation,
            "missing_gpay_retail": missing_gpay_valuation,
            "invalid_cost_values": invalid_cost_values,
            "invalid_profit_values": invalid_profit_values,
            "coverage": valuation_summary,
        },
        "valuation_summary": valuation_summary,
        "invalid_headers": invalid_headers,
        "invalid_data_types": invalid_data_types,
        "dewdrop_original_shade_numbers": {
            "records": len(dewdrop_products),
            "available": (
                len(dewdrop_products) - len(dewdrop_missing)
            ),
            "missing": dewdrop_missing,
            "warnings": data_quality_warnings,
        },
        "catalogue_issues": catalog.get("issues", {}),
    }