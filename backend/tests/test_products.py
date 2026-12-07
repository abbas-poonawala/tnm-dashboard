from datetime import date, datetime, timezone
from decimal import Decimal
from unittest import TestCase
from unittest.mock import patch

from app.data.cache import DatasetCache
from app.data.schemas import DataSnapshot
from app.services.analytics import build_analytics_precomputation
from app.services.products import (
    category_share,
    dead_stock,
    pareto,
    velocity,
)
from app.services.sales import EXPECTED_HEADERS, build_sales_workspace


def _snapshot():
    sheets = {
        "Bills": [
            EXPECTED_HEADERS["Bills"],
            ["B-1", "C-1", "1/12/2026", "10:00", "Cash", "", "", "100", "40", ""],
            ["B-2", "C-2", "2/12/2026", "11:00", "GPay", "", "", "60", "20", ""],
        ],
        "BillItems": [
            EXPECTED_HEADERS["BillItems"],
            ["B-1", "Alpha", "001", "2", "50", "30", "100"],
            ["B-2", "Beta", "002", "1", "60", "20", "60"],
        ],
        "Customers": [EXPECTED_HEADERS["Customers"]],
        "Profit": [EXPECTED_HEADERS["Profit"]],
    }
    catalog_products = [
        {"category": "Yarn", "sub_category": "Cotton", "item": "Alpha",
         "shade": "001", "barcode": None, "hook_stock": 3, "cash_price": 50,
         "gpay_price": 50, "alerts": None, "upind": 0, "uppack": 0,
         "hook_bhiwandi": 0, "total_stock_units": 3,
         "stock_value_at_cost": "30.00"},
        {"category": "Accessories", "sub_category": "Bag", "item": "Beta",
         "shade": "002", "barcode": None, "hook_stock": 4, "cash_price": 60,
         "gpay_price": 60, "alerts": None, "upind": 0, "uppack": 0,
         "hook_bhiwandi": 0, "total_stock_units": 4,
         "stock_value_at_cost": "40.00"},
        {"category": "Yarn", "sub_category": "Wool", "item": "Gamma",
         "shade": "003", "barcode": None, "hook_stock": 5, "cash_price": 20,
         "gpay_price": 20, "alerts": None, "upind": 0, "uppack": 0,
         "hook_bhiwandi": 0, "total_stock_units": 5,
         "stock_value_at_cost": "25.00"},
    ]
    sales = build_sales_workspace(sheets)
    return DataSnapshot(
        catalog={"products": catalog_products, "data_quality_warnings": []},
        valued_catalog={"products": catalog_products},
        sales=sales,
        suppliers={"article_mappings": [], "issues": []},
        registry=[],
        derived_sales={
            "analytics": build_analytics_precomputation(
                sales, catalog_products
            ),
        },
        loaded_at=datetime.now(timezone.utc),
        request_count=0,
        request_counts={},
    )


class ProductsTests(TestCase):
    def setUp(self):
        self.snapshot = _snapshot()
        cache = DatasetCache(lambda: self.snapshot)
        patcher = patch("app.services.products.get_data_cache", return_value=cache)
        patcher.start()
        self.addCleanup(patcher.stop)
        analytics_patcher = patch("app.services.analytics.get_data_cache", return_value=cache)
        analytics_patcher.start()
        self.addCleanup(analytics_patcher.stop)

    def test_pareto_ends_at_100_percent(self):
        rows = pareto(None, None)["products"]
        self.assertEqual(rows[-1]["cumulative_percent"], "100.00")
        self.assertEqual(rows[0]["item"], "Alpha")

    def test_category_shares_sum_to_100_within_rounding(self):
        categories = category_share(None, None)["categories"]
        total = sum(Decimal(c["share_percent"]) for c in categories)
        self.assertLessEqual(abs(total - 100), Decimal("0.01") * len(categories))

    def test_dead_stock_value_matches_hand_sum(self):
        # Beta sold on 2/12/2026; Gamma never sold. As of 31/12/2026
        # with a 30-day window, Alpha (sold 1/12) is also dead.
        result = dead_stock(30, today=date(2026, 12, 31))
        value = sum(Decimal(p["stock_value_at_cost"]) for p in result["products"])
        self.assertEqual(value, Decimal("55.00"))

    def test_velocity_divides_by_range_days(self):
        result = velocity(date(2026, 12, 1), date(2026, 12, 10))
        alpha = next(p for p in result["products"] if p["item"] == "Alpha")
        self.assertEqual(result["days"], 10)
        self.assertEqual(alpha["units_per_day"], "0.20")