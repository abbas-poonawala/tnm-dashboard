from datetime import date
from unittest import TestCase
from unittest.mock import patch

from conftest import catalog_product, sales_sheets, snapshot_from_sheets

from app.data.cache import DatasetCache
from app.services.restocking import get_restock_analysis


def _snapshot(products, *, items=(), incoming_log=()):
    sheets = sales_sheets(
        bills=[["B-1", "C-1", "1/12/2026", "10:00", "Cash", "", "", "100", "20", ""]] if items else [],
        items=list(items),
    )
    return snapshot_from_sheets(
        sheets,
        catalog_products=products,
        valued_catalog={"products": products},
        incoming_log=list(incoming_log),
    )


class RestockingAnalysisTests(TestCase):
    def analyze(self, products, **kwargs):
        options = {
            key: kwargs.pop(key)
            for key in ("items", "incoming_log")
            if key in kwargs
        }
        snapshot = _snapshot(products, **options)
        cache = DatasetCache(lambda: snapshot)
        with (
            patch("app.services.restocking.get_data_cache", return_value=cache),
            patch("app.services.analytics.get_data_cache", return_value=cache),
        ):
            return get_restock_analysis(
                start_date=date(2026, 12, 1),
                end_date=date(2026, 12, 7),
                as_of=date(2026, 12, 7),
                **kwargs,
            )

    def test_locations_are_converted_to_units_and_grouped_by_category(self):
        result = self.analyze([
            catalog_product(
                item="Alpha", shade="Red", packet_size=6,
                hook_stock=1, upind=2, uppack=1, hook_bhiwandi=0,
            ),
        ])
        row = result["categories"][0]["items"][0]
        self.assertEqual(row["loft_units"], 8)
        self.assertEqual(row["bhiwandi_units"], 0)
        self.assertEqual(row["low_locations"], ["hook", "bhiwandi"])
        self.assertEqual(row["suggested_source"], "loft")
        self.assertEqual(result["summary"]["hook_low"], 1)
        self.assertEqual(result["summary"]["bhiwandi_low"], 1)

    def test_missing_packet_size_does_not_silently_assume_one(self):
        result = self.analyze([
            catalog_product(
                item="Alpha", shade="Red", packet_size=None,
                hook_stock=0, upind=0, uppack=2, hook_bhiwandi=1,
            ),
        ])
        row = result["recommendations"][0]
        self.assertEqual(row["low_status"], "unknown")
        self.assertIsNone(row["total_stock_units"])
        self.assertEqual(row["recommendation"], "review")
        self.assertTrue(row["warnings"])

    def test_fast_seller_with_no_backup_stock_gets_packet_rounded_order(self):
        result = self.analyze(
            [catalog_product(
                item="Alpha", shade="Red", packet_size=6,
                hook_stock=0, upind=0, uppack=0, hook_bhiwandi=0,
            )],
            items=[["B-1", "C-1", "Alpha", "Red", "12", "100", "100", "", "20", "1200", "Catalog"]],
        )
        row = result["recommendations"][0]
        self.assertEqual(row["recommendation"], "restock_now")
        self.assertEqual(row["units_per_day"], "1.71")
        self.assertEqual(row["suggested_quantity"], 42)
        self.assertEqual(result["summary"]["restock_now"], 1)

    def test_dead_stock_requires_review_instead_of_automatic_purchase(self):
        result = self.analyze([
            catalog_product(
                item="Alpha", shade="Red", packet_size=1,
                hook_stock=0, upind=0, uppack=0, hook_bhiwandi=0,
            ),
        ])
        row = result["recommendations"][0]
        self.assertEqual(row["recommendation"], "review")
        self.assertEqual(row["suggested_quantity"], 0)
        self.assertTrue(row["is_dead_stock"])

    def test_existing_backup_stock_recommends_move_not_purchase(self):
        result = self.analyze(
            [catalog_product(
                item="Alpha", shade="Red", packet_size=6,
                hook_stock=0, upind=12, uppack=0, hook_bhiwandi=0,
            )],
            items=[["B-1", "C-1", "Alpha", "Red", "7", "100", "100", "", "20", "700", "Catalog"]],
        )
        row = result["recommendations"][0]
        self.assertEqual(row["recommendation"], "move_stock")
        self.assertEqual(row["suggested_source"], "loft")
        self.assertEqual(row["suggested_quantity"], 12)
        self.assertEqual(result["summary"]["restock_now"], 0)

    def test_incoming_stock_reduces_suggested_purchase(self):
        result = self.analyze(
            [catalog_product(
                item="Alpha", shade="Red", packet_size=1,
                hook_stock=0, upind=0, uppack=0, hook_bhiwandi=0,
            )],
            items=[["B-1", "C-1", "Alpha", "Red", "7", "100", "100", "", "20", "700", "Catalog"]],
            incoming_log=[{"item": "Alpha", "shadevariant": "Red", "qty": "100"}],
        )
        row = result["categories"][0]["items"][0]
        self.assertEqual(row["incoming_units"], 100)
        self.assertEqual(row["suggested_quantity"], 0)
        self.assertEqual(row["recommendation"], "no_action")

    def test_small_refill_handles_integer_threshold_quantity(self):
        result = self.analyze(
            [catalog_product(
                item="Alpha", shade="Red", packet_size=6,
                hook_stock=1, upind=12, uppack=0, hook_bhiwandi=0,
            )],
            items=[["B-1", "C-1", "Alpha", "Red", "1", "100", "100", "", "20", "100", "Catalog"]],
            threshold=10,
        )
        row = result["recommendations"][0]
        self.assertEqual(row["recommendation"], "small_refill")
        self.assertEqual(row["suggested_quantity"], 10)

    def test_healthy_hook_is_not_a_task_even_when_backup_is_low(self):
        result = self.analyze([
            catalog_product(
                item="Alpha", shade="Red", packet_size=6,
                hook_stock=2, upind=0, uppack=0, hook_bhiwandi=0,
            ),
        ])
        self.assertEqual(result["summary"]["low_stock_items"], 0)
        self.assertEqual(result["categories"], [])

    def test_historical_sale_prevents_never_sold_dead_stock_flag(self):
        result = self.analyze(
            [catalog_product(
                item="Alpha", shade="Red", packet_size=1,
                hook_stock=0, upind=0, uppack=0, hook_bhiwandi=0,
            )],
            items=[["B-1", "C-1", "Alpha", "Red", "1", "100", "100", "", "20", "100", "Catalog"]],
            category="yarn",
        )
        row = result["categories"][0]["items"][0]
        self.assertEqual(row["lifetime_units_sold"], 1)
        self.assertFalse(row["is_dead_stock"])
        self.assertEqual(row["recommendation"], "restock_now")
        self.assertEqual(row["suggested_quantity"], 4)

    def test_threshold_boundary_and_filters(self):
        products = [
            catalog_product(item="Alpha", shade="Red", packet_size=6, hook_stock=2, upind=0, uppack=0, hook_bhiwandi=2),
            catalog_product(item="Beta", shade="Blue", hook_stock=1, upind=0, uppack=0, hook_bhiwandi=2),
        ]
        result = self.analyze(products)
        self.assertEqual(result["summary"]["low_stock_items"], 1)
        self.assertEqual(result["summary"]["hook_low"], 1)
        filtered = self.analyze(products, category="yarn", search="beta")
        self.assertEqual(filtered["summary"]["low_stock_items"], 1)
        self.assertEqual(filtered["categories"][0]["items"][0]["item"], "Beta")
        self.assertEqual(self.analyze(products, search="alpha")["summary"]["low_stock_items"], 0)
