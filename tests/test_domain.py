from tnm_dashboard.demo_data import demo_rows
from tnm_dashboard.matching import match_product
from tnm_dashboard.models import InventoryRow
from tnm_dashboard.data_access import InventoryRepository
from tnm_dashboard.config import Settings


def test_matching_keeps_shade_variant_unit_and_pack_distinct():
    rows = demo_rows()
    candidate = InventoryRow("request", "Yarn", "Cotton", "Everyday", "Blue", "2 ply", "balls", "100g", 1)
    result = match_product(rows, candidate)
    assert len(result.matches) == 1
    assert result.matches[0].shade == "Blue"


def test_search_is_case_insensitive():
    result = InventoryRepository(Settings()).search(demo_rows(), "classic")
    assert len(result) == 3


def test_demo_sources_are_explicitly_separate():
    result = InventoryRepository(Settings()).read_inventory(demo_rows())
    assert result.sources == ["Demo Godown", "Demo Loft", "Demo Store"]
    assert not result.errors
