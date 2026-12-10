from datetime import date
from decimal import Decimal
from unittest import TestCase
from unittest.mock import patch

from conftest import catalog_product, sales_sheets, snapshot_from_sheets

from app.data.cache import DatasetCache
from app.services.analytics import get_category_analytics
from app.services.products import (
    category_share,
    dead_stock,
    inventory_metrics,
    margin_by_group,
    pareto,
    product_rollup,
    stock_ageing,
    velocity,
)


def _snapshot():
    sheets = sales_sheets(
        bills=[
            ["B-1", "C-1", "1/12/2026", "10:00", "Cash", "", "", "100", "40", ""],
            ["B-2", "C-2", "2/12/2026", "11:00", "GPay", "", "", "60", "20", ""],
        ],
        items=[
            ["B-1", "C-1", "Alpha", "001", "2", "50", "50", "", "30", "100", "Catalog"],
            ["B-2", "C-2", "Beta", "002", "1", "60", "60", "", "20", "60", "Catalog"],
        ],
    )
    products = [
        catalog_product(
            category="Yarn",
            sub_category="Cotton",
            item="Alpha",
            shade="001",
            barcode=None,
            hook_stock=3,
            cash_price=50,
            gpay_price=50,
            alerts=None,
            upind=0,
            uppack=0,
            hook_bhiwandi=0,
            total_stock_units=3,
            stock_value_at_cost="30.00",
            stock_value_at_cash_retail="150.00",
            stock_value_at_gpay_retail="150.00",
        ),
        catalog_product(
            category="Accessories",
            sub_category="Bag",
            item="Beta",
            shade="002",
            barcode=None,
            hook_stock=4,
            cash_price=60,
            gpay_price=60,
            alerts=None,
            upind=0,
            uppack=0,
            hook_bhiwandi=0,
            total_stock_units=4,
            stock_value_at_cost="40.00",
            stock_value_at_cash_retail="240.00",
            stock_value_at_gpay_retail="240.00",
        ),
        catalog_product(
            category="Yarn",
            sub_category="Wool",
            item="Gamma",
            shade="003",
            barcode=None,
            hook_stock=5,
            cash_price=20,
            gpay_price=20,
            alerts=None,
            upind=0,
            uppack=0,
            hook_bhiwandi=0,
            total_stock_units=5,
            stock_value_at_cost="25.00",
            stock_value_at_cash_retail="100.00",
            stock_value_at_gpay_retail="100.00",
        ),
    ]
    return snapshot_from_sheets(
        sheets,
        catalog_products=products,
        valued_catalog={"products": products},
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

    def test_margin_rows_include_shade_for_products(self):
        rows = margin_by_group(None, None, "product")["rows"]
        alpha = next(row for row in rows if row["name"] == "Alpha")
        self.assertEqual(alpha["shade"], "001")

    def test_category_margin_rows_have_no_shade(self):
        rows = margin_by_group(None, None, "category")["rows"]
        self.assertTrue(all(row["shade"] is None for row in rows))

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

    def test_item_rollup_reconciles_revenue_units_and_profit(self):
        rows = product_rollup(None, None, "item")["rows"]
        categories = get_category_analytics(None, None)["categories"]
        for field in ("matched_product_revenue", "recorded_item_profit", "quantity_sold"):
            self.assertEqual(
                sum(Decimal(row[field]) for row in rows),
                sum(Decimal(row[field]) for row in categories),
            )

    def test_item_rollup_calculates_top_shade_concentration(self):
        sheets = sales_sheets(
            bills=[["B-1", "C-1", "1/12/2026", "10:00", "Cash", "", "", "100", "50", ""]],
            items=[
                ["B-1", "C-1", "Alpha", "001", "1", "60", "60", "", "30", "60", "Catalog"],
                ["B-1", "C-1", "Alpha", "002", "1", "40", "40", "", "20", "40", "Catalog"],
            ],
        )
        products = [
            catalog_product(item="Alpha", shade="001", total_stock_units=1, stock_value_at_cost="10.00"),
            catalog_product(item="Alpha", shade="002", total_stock_units=1, stock_value_at_cost="10.00"),
        ]
        snapshot = snapshot_from_sheets(sheets, catalog_products=products, valued_catalog={"products": products})
        with patch("app.services.products.get_data_cache", return_value=DatasetCache(lambda: snapshot)):
            row = product_rollup(None, None, "item")["rows"][0]
        self.assertEqual(row["matched_product_revenue"], "100")
        self.assertEqual(row["shade_concentration_percent"], "60.00")
        self.assertEqual(row["shade_count"], 2)
        self.assertEqual(row["stock_value_at_cost"], "20.00")

    def test_stock_ageing_uses_last_sale_and_never_sold_bucket(self):
        rows = stock_ageing(today=date(2026, 12, 31))["products"]
        alpha = next(row for row in rows if row["item"] == "Alpha")
        gamma = next(row for row in rows if row["item"] == "Gamma")
        self.assertEqual(alpha["age_days"], 30)
        self.assertEqual(alpha["age_bucket"], "30-59 days")
        self.assertIsNone(gamma["age_days"])
        self.assertEqual(gamma["age_bucket"], "Never sold")

    def test_inventory_metrics_hand_checked_category_values_and_risk(self):
        result = inventory_metrics(date(2026, 12, 1), date(2026, 12, 2))
        yarn = next(row for row in result["categories"] if row["category"] == "Yarn")
        accessories = next(row for row in result["categories"] if row["category"] == "Accessories")

        self.assertEqual(result["days"], 2)
        self.assertEqual(yarn["stock_units"], 8)
        self.assertEqual(yarn["stock_value_at_cost"], "55.00")
        self.assertEqual(yarn["stock_value_at_cash_retail"], "250.00")
        self.assertEqual(yarn["units_sold"], "2")
        self.assertEqual(yarn["units_per_day"], "1.00")
        self.assertEqual(yarn["days_of_stock"], "8.00")
        self.assertEqual(yarn["sell_through_percent"], "20.00")
        self.assertEqual(accessories["days_of_stock"], "8.00")
        self.assertEqual(accessories["sell_through_percent"], "20.00")
        self.assertEqual(result["summary"]["known_stock_units"], 12)
        self.assertEqual(result["summary"]["units_sold"], "3")
        self.assertEqual(result["summary"]["stock_turnover"], "0.25")
        self.assertEqual(result["summary"]["at_risk_records"], 2)
        self.assertEqual(result["summary"]["unassessable_records"], 1)
        self.assertEqual(
            [(row["item"], row["risk"], row["days_of_stock"]) for row in result["risk_rows"]],
            [("Alpha", "high", "3.00"), ("Beta", "medium", "8.00")],
        )

    def test_inventory_metrics_do_not_invent_coverage_when_stock_is_unknown(self):
        products = self.snapshot.valued_catalog["products"]
        products[-1]["total_stock_units"] = None
        products[-1]["stock_value_at_cost"] = None
        result = inventory_metrics(date(2026, 12, 1), date(2026, 12, 2))
        yarn = next(row for row in result["categories"] if row["category"] == "Yarn")

        self.assertEqual(result["summary"]["known_stock_units"], 7)
        self.assertEqual(result["summary"]["unknown_stock_records"], 1)
        self.assertIsNone(result["summary"]["stock_turnover"])
        self.assertEqual(yarn["stock_units"], 3)
        self.assertIsNone(yarn["days_of_stock"])
        self.assertIsNone(yarn["sell_through_percent"])
        self.assertIsNone(yarn["stock_value_at_cost"])

    def test_inventory_metrics_rank_stocked_out_products_first(self):
        products = self.snapshot.valued_catalog["products"]
        products[0]["total_stock_units"] = 0
        products[0]["stock_value_at_cost"] = "0.00"
        result = inventory_metrics(date(2026, 12, 1), date(2026, 12, 2))

        self.assertEqual(result["risk_rows"][0]["item"], "Alpha")
        self.assertEqual(result["risk_rows"][0]["risk"], "stocked_out")
        self.assertEqual(result["risk_rows"][0]["days_of_stock"], "0.00")

    def test_inventory_metrics_leave_sales_only_categories_unassessed(self):
        sheets = sales_sheets(
            bills=[["B-1", "C-1", "1/12/2026", "10:00", "Cash", "", "", "50", "", ""]],
            items=[["B-1", "C-1", "Missing", "001", "1", "50", "50", "", "10", "50", "Misc"]],
        )
        products = [catalog_product(
            item="Alpha",
            total_stock_units=5,
            stock_value_at_cost="50.00",
            stock_value_at_cash_retail="100.00",
            stock_value_at_gpay_retail="100.00",
        )]
        snapshot = snapshot_from_sheets(
            sheets,
            catalog_products=products,
            valued_catalog={"products": products},
        )
        with patch("app.services.products.get_data_cache", return_value=DatasetCache(lambda: snapshot)):
            result = inventory_metrics(date(2026, 12, 1), date(2026, 12, 1))
        unassigned = next(row for row in result["categories"] if row["category"] == "Unassigned")

        self.assertEqual(unassigned["stock_units"], 0)
        self.assertEqual(unassigned["unknown_stock_records"], 1)
        self.assertIsNone(unassigned["days_of_stock"])
        self.assertIsNone(unassigned["sell_through_percent"])
        self.assertIsNone(unassigned["stock_value_at_cost"])
        self.assertIsNone(result["summary"]["stock_turnover"])

    def test_inventory_metrics_reject_reversed_ranges(self):
        with self.assertRaises(ValueError):
            inventory_metrics(date(2026, 12, 3), date(2026, 12, 1))
