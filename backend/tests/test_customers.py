from datetime import datetime, timezone
from unittest.mock import patch

import pytest

from app.data.schemas import DataSnapshot
from app.services.customers import get_customer, get_customers


def _record(row, **values):
    record = {
        key.casefold().replace(" ", "").replace("/", ""): value
        for key, value in values.items()
    }
    record["_row"] = row
    return record


def _snapshot():
    customers = [
        _record(
            2,
            **{
                "Customer ID": "C-101",
                "Customer Name": "Sara Patel",
                "Phone1": "9876543210",
            },
        ),
        _record(
            3,
            **{
                "Customer ID": "",
                "Customer Name": "Missing ID",
                "Phone1": "5550001234",
            },
        ),
        _record(
            4,
            **{
                "Customer ID": "DUP-1",
                "Customer Name": "Duplicate One",
            },
        ),
        _record(
            5,
            **{
                "Customer ID": " dup 1 ",
                "Customer Name": "Duplicate Two",
            },
        ),
        _record(
            6,
            **{
                "Customer ID": "C-202",
                "Customer Name": "Morgan Lee",
                "Phone2": "1112223333",
            },
        ),
    ]
    bills = [
        _record(
            2,
            **{
                "Bill No": "B-101",
                "Customer ID": "C-101",
                "Date": "01/12/2026",
            },
        ),
        _record(
            3,
            **{
                "Bill No": "B-DUP",
                "Customer ID": "DUP-1",
                "Date": "02/12/2026",
            },
        ),
    ]
    bill_items = [
        _record(
            2,
            **{
                "Bill No": "B-101",
                "Item": "Article",
                "Shade / Variant": "Blue",
                "Qty": "1",
                "Price": "10",
                "Profit": "2",
                "Total": "10",
            },
        ),
        _record(
            3,
            **{
                "Bill No": "B-DUP",
                "Item": "Article",
                "Shade / Variant": "Red",
                "Qty": "1",
                "Price": "10",
                "Profit": "2",
                "Total": "10",
            },
        ),
    ]
    return DataSnapshot(
        catalog={},
        derived_sales={
            "customer_transactions": {
                "c101": [{"bill_no": "B-101", "items": []}],
            },
        },
        sales={
            "records": {
                "Customers": customers,
                "Bills": bills,
                "BillItems": bill_items,
            }
        },
        suppliers={},
        registry=[],
        loaded_at=datetime.now(timezone.utc),
        request_count=0,
        request_counts={},
    )


def _customers_call(function, *args, **kwargs):
    class Cache:
        def get(self):
            return _snapshot()

    with patch("app.services.customers.get_data_cache", return_value=Cache()):
        return function(*args, **kwargs)


def test_summary_counts_only_unique_valid_ids_but_preserves_all_records():
    result = _customers_call(get_customers, limit=1)

    assert result["summary"] == {
        "customer_count": 5,
        "unique_customer_count": 2,
        "duplicate_customer_ids": 1,
        "rows_missing_customer_id": 1,
    }
    assert result["total"] == 5
    assert len(result["customers"]) == 1


@pytest.mark.parametrize(
    "query,expected_id",
    [
        ("101", "C-101"),
        ("sara pat", "C-101"),
        ("654321", "C-101"),
        ("morgan", "C-202"),
    ],
)
def test_search_matches_partial_customer_id_name_and_phone(query, expected_id):
    result = _customers_call(get_customers, search=query, limit=10)

    assert expected_id in [row["customer_id"] for row in result["customers"]]
    assert result["total"] == len(result["customers"])


def test_blank_and_duplicate_id_records_remain_searchable_in_directory():
    result = _customers_call(get_customers, limit=10)

    assert result["customers"][1]["customer_id"] is None
    duplicate_rows = [
        row for row in result["customers"] if row["duplicate_customer_id"]
    ]
    assert len(duplicate_rows) == 2
    assert all(row["transaction_count"] is None for row in duplicate_rows)


def test_search_pagination_uses_filtered_count_and_offset():
    result = _customers_call(get_customers, search="C-", limit=1, offset=1)

    assert result["total"] == 2
    assert result["limit"] == 1
    assert result["offset"] == 1
    assert len(result["customers"]) == 1
    assert result["customers"][0]["customer_id"] == "C-202"


def test_duplicate_customer_id_does_not_receive_ambiguous_purchase_history():
    with pytest.raises(ValueError, match="duplicated"):
        _customers_call(get_customer, "DUP-1")


def test_unique_customer_history_links_only_through_bill_customer_id():
    result = _customers_call(get_customer, "C-101")

    assert result["customer"]["customer_id"] == "C-101"
    assert [transaction["bill_no"] for transaction in result["transactions"]] == [
        "B-101"
    ]
