"""CSV serialization and full, filtered export datasets."""
import csv
import io
import json
from datetime import date
from decimal import Decimal
from typing import Any, Literal

from app.services.analytics import (
    get_category_analytics,
    get_overview_analytics,
    get_product_analytics,
    get_profitability_analytics,
    get_restocking_data,
)
from app.services.customers import get_customers
from app.services.products import inventory_metrics, product_rollup, stock_ageing
from app.services.sales import get_sales_issues, get_sales_transactions
from app.services.suppliers import get_supplier_data

ExportResource = Literal[
    "transactions", "sales-issues", "products", "profitability", "restocking",
    "customers", "suppliers", "supplier-mappings", "supplier-issues",
    "overview-daily", "overview-categories", "overview-products", "categories",
    "inventory-risk", "inventory-categories", "inventory-ageing", "product-rollup",
]


def csv_cell(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        text = "true" if value else "false"
    elif isinstance(value, (int, float, Decimal)):
        return str(value)
    elif isinstance(value, (dict, list, tuple)):
        text = json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str)
    else:
        text = str(value)
    # Prevent spreadsheet programs from evaluating untrusted cell formulas.
    if text.lstrip().startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + text
    return text


def csv_response(filename: str, rows: list[dict[str, Any]]) -> tuple[str, bytes]:
    fieldnames: list[str] = []
    seen: set[str] = set()
    for row in rows:
        for key in row:
            if key not in seen:
                seen.add(key)
                fieldnames.append(key)
    output = io.StringIO(newline="")
    writer = csv.DictWriter(output, fieldnames=fieldnames, lineterminator="\r\n")
    if fieldnames:
        writer.writeheader()
        for row in rows:
            writer.writerow({key: csv_cell(row.get(key)) for key in fieldnames})
    return filename, ("\ufeff" + output.getvalue()).encode("utf-8")


def export_rows(
    resource: ExportResource,
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    search: str | None = None,
    category: str | None = None,
    item: str | None = None,
    payment_mode: str | None = None,
    level: Literal["item", "shade"] = "shade",
) -> list[dict[str, Any]]:
    full_page = 1_000_000
    if resource == "transactions":
        return get_sales_transactions(
            limit=full_page, search=search, payment_mode=payment_mode,
        )["transactions"]
    if resource == "sales-issues":
        return get_sales_issues()["issues"]
    if resource == "products":
        return get_product_analytics(
            start_date, end_date, category, item, full_page, 0,
        )["products"]
    if resource == "profitability":
        return get_profitability_analytics(
            start_date, end_date, category, item, full_page, 0,
        )["products"]
    if resource == "restocking":
        return get_restocking_data(category, search, full_page, 0)["items"]
    if resource == "customers":
        return get_customers(search, full_page, 0)["customers"]
    if resource.startswith("supplier"):
        suppliers = get_supplier_data()
        key = {
            "suppliers": "suppliers",
            "supplier-mappings": "article_mappings",
            "supplier-issues": "issues",
        }[resource]
        return suppliers[key]
    if resource.startswith("overview"):
        overview = get_overview_analytics(start_date, end_date)
        key = {
            "overview-daily": "daily_trend",
            "overview-categories": "category_breakdown",
            "overview-products": "top_products",
        }[resource]
        return overview[key]
    if resource == "categories":
        return get_category_analytics(start_date, end_date)["categories"]
    if resource == "inventory-risk":
        return inventory_metrics(start_date, end_date)["risk_rows"]
    if resource == "inventory-categories":
        return inventory_metrics(start_date, end_date)["categories"]
    if resource == "inventory-ageing":
        return stock_ageing()["products"]
    if resource == "product-rollup":
        return product_rollup(start_date, end_date, level)["rows"]
    raise ValueError("Unsupported export resource.")
