
from datetime import date
from unittest import TestCase
from unittest.mock import patch

from conftest import catalog_product, sales_sheets, snapshot_from_sheets

from app.data.cache import DatasetCache
from app.services.analytics import (
    get_category_analytics,
    get_overview_analytics,
    get_product_analytics,
    get_profitability_analytics,
    get_restocking_data,
)


def _snapshot():
    sheets = sales_sheets(
        bills=[
            ["B-1", "C-1", "1/10/2026", "10:00", "cash", "5", "5", "150", "20", ""],
            ["B-2", "C-2", "29/7/2026", "09:00", "GPay", "", "", "90", "30", ""],
        ],
        items=[
            ["B-1", "C-1", "cotton comfy", "4", "2", "80", "80", "", "20", "140", "Catalog"],
            ["B-2", "C-2", "bag handles", "Red", "1", "90", "90", "", "30", "90", "Misc"],
            ["UNKNOWN", "", "bag handles", "Blue", "1", "80", "80", "", "20", "80", "Misc"],
        ],
        profit=[
            ["cotton comfy", "4", "999", "999", "999", "999", "999", "999", "999", "999", "999"],
            ["bag handles", "Red", "999", "999", "999", "999", "999", "999", "999", "999", "999"],
        ],
    )
    products = [
        catalog_product(
            category="yarn",
            sub_category="cotton",
            item="cotton comfy",
            shade="4",
            packet_size=None,
            barcode="S-1",
            hook_stock=4,
            cash_price=80,
            gpay_price=85,
            alerts="Low stock",
            upind=1,
            uppack=0,
            hook_bhiwandi=2,
        ),
        catalog_product(
            category="Accessories",
            sub_category="bag",
            item="bag handles",
            shade="Red",
            packet_size=None,
            barcode="B-1",
            hook_stock=8,
            cash_price=90,
            gpay_price=90,
            alerts=None,
            upind=0,
            uppack=0,
            hook_bhiwandi=0,
        ),
    ]
    return snapshot_from_sheets(
        sheets,
        catalog_products=products,
        suppliers={
            "article_mappings": [
                {
                    "category": "yarn",
                    "sub_category": "cotton",
                    "article_name": "cotton comfy",
                    "shade_variants": "4",
                    "selected_supplier": "Supplier A",
                    "duplicate": False,
                },
            ],
            "issues": [],
        },
    )


class AnalyticsTests(TestCase):
    def setUp(self):
        self.snapshot = _snapshot()
        self.cache = DatasetCache(lambda: self.snapshot)
        self.cache_patch = patch(
            "app.services.analytics.get_data_cache",
            return_value=self.cache,
        )
        self.cache_patch.start()
        self.addCleanup(self.cache_patch.stop)

    def test_overview_uses_date_bounds_and_recorded_sales_fields(self):
        result = get_overview_analytics(
            start_date=date(2026, 7, 29),
            end_date=date(2026, 7, 29),
        )

        self.assertEqual(result["metrics"]["collected_revenue"], "90")
        self.assertEqual(result["metrics"]["matched_product_revenue"], "90")
        self.assertEqual(result["metrics"]["recorded_item_profit"], "30")
        self.assertEqual(result["daily_trend"][0]["date"], "2026-07-29")
        self.assertEqual(
            result["category_breakdown"][0]["category"],
            "Accessories",
        )
        self.assertEqual(result["data_quality"]["orphan_bill_item_rows"], 1)

    def test_analytics_exclude_charges_and_current_reference_prices(self):
        result = get_overview_analytics(
            start_date=date(2026, 10, 1),
            end_date=date(2026, 10, 1),
        )

        self.assertEqual(result["metrics"]["collected_revenue"], "150")
        self.assertEqual(result["metrics"]["matched_product_revenue"], "140")
        self.assertEqual(result["metrics"]["recorded_item_profit"], "20")

    def test_category_product_and_profitability_filters_use_backend_results(self):
        categories = get_category_analytics(
            start_date=date(2026, 10, 1),
            end_date=date(2026, 10, 1),
        )
        products = get_product_analytics(
            start_date=date(2026, 10, 1),
            end_date=date(2026, 10, 1),
            category="yarn",
            item="cotton comfy",
        )
        profitability = get_profitability_analytics(
            start_date=date(2026, 10, 1),
            end_date=date(2026, 10, 1),
            category="yarn",
        )

        yarn = next(
            row for row in categories["categories"]
            if row["category"] == "yarn"
        )
        self.assertEqual(yarn["matched_product_revenue"], "140")
        self.assertEqual(len(products["products"]), 1)
        self.assertEqual(products["products"][0]["item"], "cotton comfy")
        self.assertEqual(
            profitability["summary"]["recorded_item_profit"],
            "20",
        )
        self.assertEqual(
            profitability["products"][0]["recorded_margin_percent"],
            "14.29",
        )

    def test_restocking_only_uses_existing_alerts_and_supplier_mapping(self):
        result = get_restocking_data()

        self.assertEqual(result["total"], 1)
        self.assertEqual(result["items"][0]["item"], "cotton comfy")
        self.assertEqual(result["items"][0]["supplier"], "Supplier A")
        self.assertNotIn("suggested_quantity", result["items"][0])

