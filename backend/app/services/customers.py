from collections import defaultdict
from typing import Any

from app.data.cache import get_data_cache
from app.data.parser import normalise_header
from app.services.sales import (
    build_customer_transactions,
    build_sales_transactions,
    sales_record_value,
)


CUSTOMER_FIELDS = {
    "customer_id": "Customer ID",
    "customer_name": "Customer Name",
    "phone1": "Phone1",
    "phone2": "Phone2",
    "first_visit": "First Visit",
    "last_visit": "Last Visit",
    "expenditure": "Expenditure",
    "total_bills": "Total Bills",
    "points": "Points",
}


def _display_value(value: Any) -> str | None:
    if value is None:
        return None
    result = str(value).strip()
    return result or None


def _customer_record(
    record: dict[str, Any],
    duplicate_ids: set[str],
    transactions_by_customer: dict[str, list[dict[str, Any]]],
) -> dict[str, Any]:
    customer_id = _display_value(sales_record_value(record, "Customer ID"))
    key = normalise_header(customer_id)
    is_duplicate = bool(key and key in duplicate_ids)
    fields = {
        response_key: _display_value(sales_record_value(record, header))
        for response_key, header in CUSTOMER_FIELDS.items()
    }
    return {
        "sheet_row": record["_row"],
        **fields,
        "duplicate_customer_id": is_duplicate,
        "transaction_count": (
            None
            if is_duplicate or not key
            else len(transactions_by_customer.get(key, []))
        ),
    }


def _customer_dataset() -> tuple[list[dict[str, Any]], dict[str, list[dict[str, Any]]], dict[str, int]]:
    snapshot = get_data_cache().get()
    sales = snapshot.sales
    customer_records = sales["records"]["Customers"]

    customer_rows_by_id: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for record in customer_records:
        key = normalise_header(sales_record_value(record, "Customer ID"))
        if key:
            customer_rows_by_id[key].append(record)

    duplicate_ids = {
        key for key, records in customer_rows_by_id.items() if len(records) > 1
    }
    transactions_by_customer = snapshot.derived_sales.get(
        "customer_transactions"
    )
    if transactions_by_customer is None:
        transactions = snapshot.derived_sales.get("transactions")
        if transactions is None:
            transactions = build_sales_transactions(sales)
            transactions_by_customer = build_customer_transactions(
                sales,
                transactions,
            )
        else:
            transactions_by_customer = defaultdict(list)
            for transaction in transactions:
                key = normalise_header(transaction["customer_id"])
                if key and key not in duplicate_ids:
                    transactions_by_customer[key].append(transaction)

    customers = [
        _customer_record(record, duplicate_ids, transactions_by_customer)
        for record in customer_records
    ]
    summary = {
        "customer_count": len(customers),
        "unique_customer_count": sum(
            len(records) == 1
            for records in customer_rows_by_id.values()
        ),
        "duplicate_customer_ids": sum(
            len(records) - 1
            for records in customer_rows_by_id.values()
            if len(records) > 1
        ),
        "rows_missing_customer_id": sum(
            not normalise_header(sales_record_value(record, "Customer ID"))
            for record in customer_records
        ),
    }
    return customers, transactions_by_customer, summary


def get_customers(
    search: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    customers, _, summary = _customer_dataset()
    query = search.strip().casefold() if search else ""
    matching = customers
    if query:
        searchable_fields = (
            "customer_id",
            "customer_name",
            "phone1",
            "phone2",
        )
        matching = [
            customer
            for customer in customers
            if any(
                query in str(customer[field] or "").casefold()
                for field in searchable_fields
            )
        ]

    return {
        "status": "completed",
        "summary": summary,
        "total": len(matching),
        "limit": limit,
        "offset": offset,
        "customers": matching[offset:offset + limit],
    }


def get_customer(customer_id: str) -> dict[str, Any] | None:
    customers, transactions_by_customer, _ = _customer_dataset()
    target = normalise_header(customer_id)
    matches = [
        customer
        for customer in customers
        if normalise_header(customer["customer_id"]) == target
    ]

    if not matches:
        return None
    if len(matches) > 1:
        raise ValueError("This Customer ID is duplicated; its purchase history is ambiguous.")

    customer = matches[0]
    return {
        "status": "completed",
        "customer": customer,
        "transactions": transactions_by_customer.get(target, []),
    }
