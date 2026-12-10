from datetime import date
from unittest import TestCase
from unittest.mock import patch

from conftest import catalog_product, sales_sheets, snapshot_from_sheets

from app.data.cache import DatasetCache
from app.services.colour_of_week import (
    build_colour_of_week_analytics,
    get_colour_of_week_analytics,
)


def _snapshot():
    sheets = sales_sheets(
        bills=[
            ["B-1", "C-1", "1/12/2026", "10:00", "Cash", "", "", "250", "40", ""],
            ["B-2", "C-2", "2/12/2026", "11:00", "Cash", "", "", "120", "25", ""],
            ["B-3", "C-3", "3/12/2026", "12:00", "Cash", "", "", "50", "", ""],
        ],
        items=[
            ["B-1", "C-1", "cotton comfy", "4", "2", "100", "90", "  colour   OF the week  ", "30", "180", "Catalog"],
            ["B-1", "C-1", "cotton comfy", "5", "1", "80", "70", "Colour of the Week", "10", "70", "Catalog"],
            ["B-2", "C-2", "cotton comfy", "4", "1", "90", "80", "Colour of the Week", "20", "80", "Catalog"],
            ["B-2", "C-2", "bag handles", "Red", "1", "50", "40", "", "5", "40", "Misc"],
            ["B-3", "C-3", "mystery yarn", "Blue", "bad", "100", "90", "Colour of the Week", "", "bad", "Catalog"],
            ["UNKNOWN", "", "mystery yarn", "Blue", "1", "100", "90", "Colour of the Week", "10", "90", "Catalog"],
        ],
    )
    return snapshot_from_sheets(
        sheets,
        catalog_products=[
            catalog_product(item="Cotton Comfy", shade="4", category="Yarn"),
            catalog_product(item="Cotton Comfy", shade="5", category="Yarn"),
            catalog_product(item="Bag Handles", shade="Red", category="Accessories"),
        ],
    )


class ColourOfWeekTests(TestCase):
    def setUp(self):
        self.snapshot = _snapshot()
        self.cache = DatasetCache(lambda: self.snapshot)
        self.cache_patch = patch(
            "app.services.colour_of_week.get_data_cache",
            return_value=self.cache,
        )
        self.cache_patch.start()
        self.addCleanup(self.cache_patch.stop)

    def test_tagged_lines_are_aggregated_by_item_and_shade(self):
        result = get_colour_of_week_analytics(
            date(2026, 12, 1),
            date(2026, 12, 2),
        )

        self.assertEqual(result["reason"], "Colour of the Week")
        self.assertEqual(result["summary"], {
            "line_count": 3,
            "bill_count": 2,
            "variant_count": 2,
            "units_sold": "4",
            "matched_product_revenue": "330",
            "recorded_item_profit": "60",
            "recorded_margin_percent": "18.18",
            "revenue_share_percent": "89.19",
            "average_revenue_per_bill": "165.00",
        })
        self.assertEqual(result["data_quality"], {
            "unmatched_catalog_item_rows": 0,
            "invalid_product_total_rows": 0,
            "invalid_recorded_profit_rows": 0,
            "invalid_quantity_rows": 0,
        })
        self.assertEqual(
            [(row["item"], row["shade"], row["quantity_sold"]) for row in result["colours"]],
            [("Cotton Comfy", "4", "3"), ("Cotton Comfy", "5", "1")],
        )
        self.assertEqual(result["colours"][0]["bill_count"], 2)

    def test_invalid_and_unmatched_tagged_lines_are_reported(self):
        result = build_colour_of_week_analytics(
            self.snapshot,
            date(2026, 12, 3),
            date(2026, 12, 3),
        )

        self.assertEqual(result["summary"]["line_count"], 1)
        self.assertEqual(result["summary"]["units_sold"], "0")
        self.assertEqual(result["summary"]["matched_product_revenue"], "0")
        self.assertEqual(result["data_quality"], {
            "unmatched_catalog_item_rows": 1,
            "invalid_product_total_rows": 1,
            "invalid_recorded_profit_rows": 1,
            "invalid_quantity_rows": 1,
        })
        self.assertEqual(result["colours"][0]["category"], "Unassigned")

    def test_empty_result_and_reversed_date_validation(self):
        result = get_colour_of_week_analytics(
            date(2026, 12, 4),
            date(2026, 12, 5),
        )
        self.assertEqual(result["colours"], [])
        self.assertEqual(result["summary"]["variant_count"], 0)
        self.assertIsNone(result["summary"]["recorded_margin_percent"])

        with self.assertRaises(ValueError):
            get_colour_of_week_analytics(date(2026, 12, 5), date(2026, 12, 4))
