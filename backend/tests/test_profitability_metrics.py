from datetime import date
from unittest.mock import patch

from conftest import catalog_product, sales_sheets, snapshot_from_sheets

from app.services.analytics import get_profitability_analytics


def _snapshot():
    sheets = sales_sheets(
        bills=[
            ["B-1", "C-1", "1/10/2026", "10:00", "Cash", "5", "5", "150", "20", ""],
            ["B-2", "C-2", "29/7/2026", "09:00", "GPay", "", "", "90", "30", ""],
            ["B-3", "C-3", "2/10/2026", "09:00", "Cash", "", "", "invalid", "10", ""],
        ],
        items=[
            ["B-1", "C-1", "cotton comfy", "4", "2", "70", "70", "", "20", "140", "Catalog"],
            ["B-2", "C-2", "bag handles", "Red", "1", "90", "90", "", "30", "90", "Misc"],
        ],
        profit=[
            ["cotton comfy", "4", "60", "80", "85", "", "", "20", "25", "", ""],
            ["bag handles", "Red", "60", "100", "90", "", "", "40", "30", "", ""],
        ],
    )
    products = [
        catalog_product(category="Yarn", item="cotton comfy", shade="4", cash_price=80, gpay_price=85),
        catalog_product(category="Accessories", item="bag handles", shade="Red", cash_price=100, gpay_price=90),
    ]
    return snapshot_from_sheets(sheets, catalog_products=products, include_transactions=True)


def _call(**kwargs):
    class Cache:
        def get(self):
            return _snapshot()

    with patch("app.services.analytics.get_data_cache", return_value=Cache()):
        return get_profitability_analytics(**kwargs)


def test_waterfall_reconciles_gross_profit_to_recorded_total_profit():
    result = _call(start_date=date(2026, 7, 1), end_date=date(2026, 10, 31))
    waterfall = result["waterfall"]

    assert waterfall["bill_count"] == 2
    assert waterfall["excluded_bill_count"] == 1
    assert waterfall["exclusion_reasons"]["invalid_final_total"] == 1
    assert waterfall["collected_revenue"] == "240"
    assert waterfall["product_revenue"] == "230"
    assert waterfall["implied_cogs"] == "180"
    assert waterfall["gross_profit"] == "50"
    assert waterfall["matched_product_revenue"] == "230"
    assert waterfall["product_revenue_variance"] == "0"
    assert waterfall["recorded_item_profit"] == "50"
    assert waterfall["gross_profit_variance"] == "0"
    assert waterfall["courier_charges"] == "5"
    assert waterfall["gpay_charges"] == "5"
    assert waterfall["profit_after_charges"] == "40"
    assert waterfall["net_profit"] is None
    assert waterfall["net_profit_status"] == "unavailable_full_overheads_not_recorded"


def test_margin_trend_uses_waterfall_bills_and_selected_grain():
    result = _call(start_date=date(2026, 7, 29), end_date=date(2026, 10, 1))
    trend = result["margin_trend"]

    assert trend["grain"] == "weekly"
    assert trend["excluded_bill_count"] == 0
    assert len(trend["series"]) == 10
    october = next(row for row in trend["series"] if row["period_start"] == "2026-09-30")
    assert october["product_revenue"] == "140"
    assert october["gross_profit"] == "20"
    assert october["margin_percent"] == "14.29"
    assert october["profit_after_charges"] == "10"


def test_discount_leakage_compares_sold_price_with_current_list_price():
    result = _call(start_date=date(2026, 7, 1), end_date=date(2026, 10, 31))
    leakage = result["discount_leakage"]

    assert leakage["reference_basis"] == "current_profit_sheet_list_prices"
    assert leakage["matched_line_count"] == 2
    assert leakage["excluded_line_count"] == 0
    assert leakage["expected_revenue"] == "250"
    assert leakage["sold_revenue"] == "230"
    assert leakage["discount_leakage"] == "20"
    assert leakage["premium_revenue"] == "0"
    assert leakage["net_variance"] == "20"
    assert leakage["leakage_percent"] == "8.00"
    assert leakage["products"][0]["item"] == "cotton comfy"
    assert leakage["products"][0]["discount_leakage"] == "20"


def test_margin_pareto_ranks_recorded_profit_and_cumulative_share():
    result = _call(start_date=date(2026, 7, 1), end_date=date(2026, 10, 31))
    pareto = result["margin_pareto"]

    assert pareto["total_profit"] == "50"
    assert pareto["product_count"] == 2
    assert pareto["products"][0]["item"] == "bag handles"
    assert pareto["products"][0]["recorded_item_profit"] == "30"
    assert pareto["products"][0]["cumulative_profit_percent"] == "60.00"
    assert pareto["products"][1]["cumulative_profit_percent"] == "100.00"


def test_duplicate_profit_references_are_excluded_from_leakage():
    snapshot = _snapshot()
    snapshot.sales["records"]["Profit"].append(dict(snapshot.sales["records"]["Profit"][0]))

    class Cache:
        def get(self):
            return snapshot

    with patch("app.services.analytics.get_data_cache", return_value=Cache()):
        result = get_profitability_analytics(start_date=date(2026, 7, 1), end_date=date(2026, 10, 31))

    leakage = result["discount_leakage"]
    assert leakage["duplicate_reference_records"] == 1
    assert leakage["matched_line_count"] == 1
    assert leakage["excluded_line_count"] == 1
    assert leakage["exclusion_reasons"]["missing_or_ambiguous_reference"] == 1
    assert leakage["discount_leakage"] == "0"


def test_product_filters_flow_through_all_new_sections():
    result = _call(
        start_date=date(2026, 7, 1),
        end_date=date(2026, 10, 31),
        category="yarn",
    )

    assert result["waterfall"]["bill_count"] == 1
    assert result["waterfall"]["gross_profit"] == "20"
    assert result["waterfall"]["gross_profit_variance"] == "0"
    assert result["discount_leakage"]["matched_line_count"] == 1
    assert result["discount_leakage"]["discount_leakage"] == "20"
    assert result["margin_pareto"]["product_count"] == 1
    assert result["margin_pareto"]["total_profit"] == "20"
