from app.services.catalog import enrich_catalog_valuation


def _catalog(**overrides):
    product = {
        "item": "Jeans", "shade": "Blue", "packet_size": 5,
        "hook_stock": 2, "upind": 3, "uppack": 4, "hook_bhiwandi": 1,
    }
    product.update(overrides)
    return {"products": [product]}


COST = [{"item": "Jeans", "shadevariant": "Blue", "costprice": "100"}]


def test_catalog_valuation_uses_packet_multiplier_and_cost_price():
    product = enrich_catalog_valuation(_catalog(), COST)["products"][0]
    assert product["total_stock_units"] == 30
    assert product["cost_price"] == "100"
    assert product["stock_value_at_cost"] == "3000.00"


def test_duplicate_cost_reference_is_not_guessed():
    catalog = _catalog(packet_size=1, upind=0, uppack=0, hook_bhiwandi=0)
    profit = COST + [{"item": "Jeans", "shadevariant": "Blue", "costprice": "110"}]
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
    profit = [{"item": "Jeans", "shadevariant": "Blue", "costprice": "12.35"}]
    product = enrich_catalog_valuation(catalog, profit)["products"][0]
    assert product["stock_value_at_cost"] == "37.05"
