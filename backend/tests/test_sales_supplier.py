from datetime import datetime, timezone
from unittest import TestCase
from unittest.mock import patch

from app.data.cache import DatasetCache
from app.data.schemas import DataSnapshot
from app.services.catalog import build_catalog
from app.services.sales import (
    EXPECTED_HEADERS,
    audit_sales_data,
    build_customer_transactions,
    build_sales_transactions,
    build_sales_workspace,
    get_sales_workspace,
    get_sales_transactions,
)
from app.services.customers import get_customer, get_customers
from app.services.suppliers import (
    MAPPING_HEADERS,
    SUPPLIER_HEADERS,
    build_supplier_dataset,
    get_supplier_data,
)
from app.api.sources import read_registry


def _sales_sheets():
    return {
        "Bills": [
            EXPECTED_HEADERS["Bills"],
            ["B-1", "C-1", "1/10/2026", "10:00", "cash", "", "", "100", "40", ""],
            ["B-2", "C-1", "29/7/2026", "09:00", "CASH", "", "", "80", "30", ""],
        ],
        "BillItems": [
            EXPECTED_HEADERS["BillItems"],
            ["B-1", "Aster", "001", "1", "100", "40", "100"],
        ],
        "Customers": [
            EXPECTED_HEADERS["Customers"],
            ["C-1", "Private Customer", "111", "222", "", "", "180", "2", "0"],
        ],
        "Profit": [EXPECTED_HEADERS["Profit"]],
    }


def _derived_sales(sales):
    transactions = build_sales_transactions(sales)
    return {
        "transactions": transactions,
        "customer_transactions": build_customer_transactions(
            sales,
            transactions,
        ),
    }


class SharedSalesSupplierTests(TestCase):
    def test_customer_profiles_and_purchase_history_use_shared_sales_cache(self):
        sales = build_sales_workspace(_sales_sheets())
        snapshot = DataSnapshot(
            catalog={},
            derived_sales=_derived_sales(sales),
            sales=sales,
            suppliers={},
            registry=[],
            loaded_at=datetime.now(timezone.utc),
            request_count=0,
            request_counts={},
        )

        with (
            patch(
                "app.services.customers.get_data_cache",
                return_value=DatasetCache(lambda: snapshot),
            ),
            patch(
                "app.services.sales.get_sales_workspace",
                return_value=sales,
            ),
        ):
            result = get_customers(limit=10)
            name_search = get_customers(search="private customer", limit=10)
            detail = get_customer("C-1")
            audit = audit_sales_data()

        customer = result["customers"][0]
        self.assertEqual(customer["customer_name"], "Private Customer")
        self.assertEqual(customer["phone1"], "111")
        self.assertEqual(customer["phone2"], "222")
        self.assertEqual(customer["transaction_count"], 2)
        self.assertEqual(name_search["total"], 1)
        self.assertEqual(
            name_search["customers"][0]["customer_id"],
            "C-1",
        )
        self.assertEqual(
            [row["bill_no"] for row in detail["transactions"]],
            ["B-1", "B-2"],
        )
        self.assertEqual(detail["transactions"][0]["items"][0]["total"], "100")
        self.assertNotIn("Private Customer", str(audit))
        self.assertNotIn("111", str(audit))
        self.assertNotIn("C-1", str(audit))

    def test_duplicate_customer_ids_do_not_receive_ambiguous_history(self):
        sheets = _sales_sheets()
        sheets["Customers"].append([
            "C-1", "Second Customer Record", "333", "", "", "", "0", "0", "0",
        ])
        sales = build_sales_workspace(sheets)
        snapshot = DataSnapshot(
            catalog={},
            derived_sales=_derived_sales(sales),
            sales=sales,
            suppliers={},
            registry=[],
            loaded_at=datetime.now(timezone.utc),
            request_count=0,
            request_counts={},
        )

        with patch(
            "app.services.customers.get_data_cache",
            return_value=DatasetCache(lambda: snapshot),
        ):
            result = get_customers(limit=10)
            with self.assertRaisesRegex(ValueError, "purchase history is ambiguous"):
                get_customer("C-1")

        duplicate_records = [
            row for row in result["customers"] if row["customer_id"] == "C-1"
        ]
        self.assertEqual(len(duplicate_records), 2)
        self.assertTrue(all(row["duplicate_customer_id"] for row in duplicate_records))
        self.assertTrue(all(row["transaction_count"] is None for row in duplicate_records))

    def test_transactions_sort_parsed_dates_and_preserve_raw_payment_mode(self):
        sales = build_sales_workspace(_sales_sheets())
        snapshot = DataSnapshot(
            catalog={},
            derived_sales=_derived_sales(sales),
            sales=sales,
            suppliers={},
            registry=[],
            loaded_at=datetime.now(timezone.utc),
            request_count=0,
            request_counts={},
        )
        cache = DatasetCache(lambda: snapshot)

        with patch("app.services.sales.get_data_cache", return_value=cache):
            transactions = get_sales_transactions()["transactions"]
            searched = get_sales_transactions(search="B-2", limit=1)
            cash_filtered = get_sales_transactions(payment_mode="cash")
            audit = audit_sales_data()

        self.assertEqual(
            [row["date"] for row in transactions],
            ["1/10/2026", "29/7/2026"],
        )
        self.assertEqual(searched["transactions"][0]["bill_no"], "B-2")
        self.assertEqual(cash_filtered["total"], 2)
        self.assertEqual(cash_filtered["available_payment_modes"], ["Cash"])
        self.assertEqual(transactions[0]["payment_mode"], "cash")
        self.assertEqual(
            audit["bills"]["payment_mode_distribution"],
            {"Cash": 2},
        )
        self.assertNotIn("Private Customer", str(audit))
        self.assertNotIn("111", str(audit))
        self.assertNotIn("C-1", str(audit))

    def test_orphan_and_ambiguous_bill_items_are_not_matched(self):
        sheets = _sales_sheets()
        sheets["Bills"].append([
            "B-1", "C-1", "1/10/2026", "11:00", "Cash",
            "", "", "100", "40", "",
        ])
        sheets["BillItems"].append([
            "ORPHAN", "Aster", "002", "1", "100", "40", "100",
        ])
        sales = build_sales_workspace(sheets)
        snapshot = DataSnapshot(
            catalog={},
            derived_sales=_derived_sales(sales),
            sales=sales,
            suppliers={},
            registry=[],
            loaded_at=datetime.now(timezone.utc),
            request_count=0,
            request_counts={},
        )

        with patch(
            "app.services.sales.get_data_cache",
            return_value=DatasetCache(lambda: snapshot),
        ):
            transactions = get_sales_transactions()["transactions"]

        duplicated = [row for row in transactions if row["bill_no"] == "B-1"]
        self.assertEqual(len(duplicated), 2)
        self.assertTrue(all(not row["items"] for row in duplicated))

    def test_catalog_sales_and_supplier_services_share_one_cached_snapshot(self):
        snapshot = DataSnapshot(
            catalog={"products": ["cached-catalog"]},
            sales={"records": {"Bills": []}},
            suppliers={"suppliers": ["cached-suppliers"]},
            registry=[],
            loaded_at=datetime.now(timezone.utc),
            request_count=0,
            request_counts={},
        )
        calls = 0

        def loader():
            nonlocal calls
            calls += 1
            return snapshot

        cache = DatasetCache(loader)
        with (
            patch("app.data.cache.get_data_cache", return_value=cache),
            patch("app.services.sales.get_data_cache", return_value=cache),
            patch("app.api.sources.get_data_cache", return_value=cache),
        ):
            self.assertEqual(build_catalog(), snapshot.catalog)
            self.assertEqual(read_registry()["items"], [])
            self.assertEqual(get_sales_workspace(), snapshot.sales)
            self.assertEqual(get_supplier_data(), snapshot.suppliers)
            self.assertEqual(calls, 1)

    def test_supplier_duplicates_are_flagged_and_not_arbitrarily_selected(self):
        supplier_values = [list(SUPPLIER_HEADERS)]
        mapping_values = [
            list(MAPPING_HEADERS),
            ["Fabric", "Cotton", "Aster", "001", "Supplier A", "1", "", "",],
            ["Fabric", "Cotton", "Aster", "001", "Supplier B", "2", "", "",],
        ]

        result = build_supplier_dataset(supplier_values, mapping_values)

        self.assertEqual(len(result["article_mappings"]), 2)
        self.assertTrue(all(
            mapping["duplicate"]
            for mapping in result["article_mappings"]
        ))
        self.assertTrue(all(
            mapping["selected_supplier"] is None
            for mapping in result["article_mappings"]
        ))
        self.assertEqual(
            sum(issue["type"] == "duplicate_supplier_mapping" for issue in result["issues"]),
            1,
        )

    def test_supplier_priority_and_missing_priority_rules(self):
        supplier_values = [list(SUPPLIER_HEADERS)]
        mapping_values = [
            list(MAPPING_HEADERS),
            ["Fabric", "Cotton", "Aster", "001", "Supplier A", "4", "Supplier B", "2"],
            ["Fabric", "Cotton", "Aster", "002", "Supplier C", "", "", ""],
        ]

        result = build_supplier_dataset(supplier_values, mapping_values)

        self.assertEqual(
            result["article_mappings"][0]["selected_supplier"],
            "Supplier B",
        )
        self.assertIsNone(
            result["article_mappings"][1]["selected_supplier"],
        )
        self.assertTrue(any(
            issue["type"] == "missing_supplier_priority"
            for issue in result["issues"]
        ))
