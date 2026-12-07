from datetime import datetime, timezone
from typing import Any

from app.data.schemas import DataSnapshot
from app.services.analytics import build_analytics_precomputation
from app.services.sales import (
    EXPECTED_HEADERS,
    build_customer_transactions,
    build_sales_transactions,
    build_sales_workspace,
)


def record(row: int | None = None, **values: Any) -> dict[str, Any]:
    """Build a normalized sheet record while preserving its source row."""
    result = {
        key.casefold().replace(" ", "").replace("/", ""): value
        for key, value in values.items()
    }
    if row is not None:
        result["_row"] = row
    return result


def catalog_product(**overrides: Any) -> dict[str, Any]:
    """Build a catalogue product with sensible shared defaults."""
    product = {
        "category": "Yarn",
        "sub_category": "Cotton",
        "item": "Cotton Comfy",
        "shade": "4",
        "packet_size": 6,
        "hook_stock": 2,
        "upind": 1,
        "uppack": 2,
        "hook_bhiwandi": 1,
        "cash_price": 80,
        "gpay_price": 85,
        "barcode": None,
        "alerts": None,
    }
    product.update(overrides)
    return product


def sales_sheets(
    *,
    bills: list[list[Any]] | tuple[list[Any], ...] = (),
    items: list[list[Any]] | tuple[list[Any], ...] = (),
    customers: list[list[Any]] | tuple[list[Any], ...] = (),
    profit: list[list[Any]] | tuple[list[Any], ...] = (),
) -> dict[str, list[list[Any]]]:
    """Build sheet values with the production headers already present."""
    return {
        "Bills": [EXPECTED_HEADERS["Bills"], *bills],
        "BillItems": [EXPECTED_HEADERS["BillItems"], *items],
        "Customers": [EXPECTED_HEADERS["Customers"], *customers],
        "Profit": [EXPECTED_HEADERS["Profit"], *profit],
    }


def make_snapshot(**overrides: Any) -> DataSnapshot:
    """Build a snapshot for tests that intentionally use partial datasets."""
    values: dict[str, Any] = {
        "catalog": {},
        "sales": {},
        "suppliers": {},
        "registry": [],
        "loaded_at": datetime.now(timezone.utc),
        "request_count": 0,
        "request_counts": {},
    }
    values.update(overrides)
    return DataSnapshot(**values)


def snapshot_from_sheets(
    sheets: dict[str, list[list[Any]]],
    *,
    catalog_products: list[dict[str, Any]] | None = None,
    include_analytics: bool = True,
    include_transactions: bool = False,
    **overrides: Any,
) -> DataSnapshot:
    """Build the same derived data used by the loader for sheet fixtures."""
    products = catalog_products or []
    sales = build_sales_workspace(sheets)
    derived_sales: dict[str, Any] = {}

    if include_analytics:
        derived_sales["analytics"] = build_analytics_precomputation(
            sales,
            products,
        )

    if include_transactions:
        transactions = build_sales_transactions(sales)
        derived_sales["transactions"] = transactions
        derived_sales["customer_transactions"] = build_customer_transactions(
            sales,
            transactions,
        )

    values: dict[str, Any] = {
        "catalog": {
            "products": products,
            "data_quality_warnings": [],
        },
        "derived_sales": derived_sales,
        "sales": sales,
        "suppliers": {
            "article_mappings": [],
            "issues": [],
        },
        "registry": [],
    }
    values.update(overrides)
    return make_snapshot(**values)
