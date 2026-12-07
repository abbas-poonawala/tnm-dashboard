from app.services.catalog import enrich_catalog_valuation
from conftest import catalog_product


def _catalog(**overrides):
    values = {
        "item": "dewdrop",
        "shade": "1",
        "packet_size": 6,
        "hook_stock": 2,
        "upind": 3,
        "uppack": 4,
        "hook_bhiwandi": 1,
    }
    values.update(overrides)
    return {"products": [catalog_product(**values)]}


COST = [{"item": "dewdrop", "shadevariant": "1", "costprice": "100"}]


def test_catalog_valuation_uses_packet_multiplier_and_cost_price():
    product = enrich_catalog_valuation(_catalog(), COST)["products"][0]
    assert product["total_stock_units"] == 35
    assert product["cost_price"] == "100"
    assert product["stock_value_at_cost"] == "3500.00"


def test_duplicate_cost_reference_is_not_guessed():
    catalog = _catalog(packet_size=1, upind=0, uppack=0, hook_bhiwandi=0)
    profit = COST + [{"item": "dewdrop", "shadevariant": "1", "costprice": "110"}]
    product = enrich_catalog_valuation(catalog, profit)["products"][0]
    assert product["cost_price"] is None
    assert product["stock_value_at_cost"] is None


def test_blank_stock_cells_count_as_zero():
    catalog = _catalog(upind=None, uppack=None, hook_bhiwandi=None)
    product = enrich_catalog_valuation(catalog, COST)["products"][0]
    assert product["total_stock_units"] == 2


def test_missing_packet_size_only_blocks_total_when_packet_stock_exists():
    with_packets = enrich_catalog_valuation(_catalog(packet_size=None), COST)["products"][0]
    assert with_packets["total_stock_units"] is None
    no_packets = enrich_catalog_valuation(
        _catalog(packet_size=None, uppack=0, hook_bhiwandi=None), COST
    )["products"][0]
    assert no_packets["total_stock_units"] == 5


def test_does_not_modify_the_cached_catalogue():
    catalog = _catalog()
    enrich_catalog_valuation(catalog, COST)
    assert "total_stock_units" not in catalog["products"][0]


def test_money_is_exact_decimal_not_float():
    catalog = _catalog(packet_size=1, hook_stock=3, upind=0, uppack=0, hook_bhiwandi=0)
    profit = [{"item": "dewdrop", "shadevariant": "1", "costprice": "12.35"}]
    product = enrich_catalog_valuation(catalog, profit)["products"][0]
    assert product["stock_value_at_cost"] == "37.05"


def test_profit_reference_matches_item_and_shade_and_values_retail_stock():
    profit = [{
        "item": "DEWDROP",
        "shadevariant": "1",
        "costprice": "10",
        "cashsellingprice": "20",
        "gpaysellingprice": "",
        "cashpacketprice": "100",
        "gpaypacketprice": "",
    }]

    product = enrich_catalog_valuation(_catalog(), profit)["products"][0]

    assert product["stock_value_at_cost"] == "350.00"
    assert product["stock_value_at_cash_retail"] == "600.00"
    assert product["stock_value_at_gpay_retail"] == "600.00"
    assert product["profit_reference"]["status"] == "matched"
    assert product["profit_reference"]["source_values"]["cash_packet_price"] == "100"
    assert product["profit_reference"]["effective_prices"]["gpay_unit_price"] == "20.00"
    assert product["profit_reference"]["gpay_packet_price_fallback"] is True


def test_ambiguous_and_unmatched_profit_rows_are_reported_without_joining():
    catalog = {"products": [
        _catalog()["products"][0],
        _catalog()["products"][0],
    ]}
    profit = COST + [
        {"item": "unregistered", "shadevariant": "Blue", "costprice": "5"},
    ]

    result = enrich_catalog_valuation(catalog, profit)

    assert all(
        product["profit_reference"]["status"] == "ambiguous"
        for product in result["products"]
    )
    assert result["valuation_issues"]["ambiguous_profit_matches"]
    assert result["valuation_summary"]["unmatched_profit_record_count"] == 1
    assert result["valuation_issues"]["unmatched_profit_records"][0]["item"] == "unregistered"


def test_missing_cost_is_not_valued_and_missing_retail_inputs_stay_unavailable():
    product = enrich_catalog_valuation(
        _catalog(),
        [{
            "item": "dewdrop",
            "shadevariant": "1",
            "costprice": "",
            "cashsellingprice": "20",
            "cashpacketprice": "",
        }],
    )["products"][0]

    assert product["cost_data_status"] == "missing"
    assert product["stock_value_at_cost"] is None
    assert product["stock_value_at_cash_retail"] is None
    assert product["stock_value_at_gpay_retail"] is None
