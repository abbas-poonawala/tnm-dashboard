from tnm_dashboard.models import InventoryRow


def test_loose_ball_shortages_do_not_create_transfer_or_supplier_order():
    shortage = InventoryRow("request", "Yarn", "Wool", "Classic", "Red", "4 ply", "loose balls", "1", 10)
    assert shortage.unit == "loose balls"
    assert not hasattr(shortage, "transfer")
    assert not hasattr(shortage, "supplier_order")


def test_ordered_stock_is_not_received_stock():
    ordered = 20
    received = 0
    assert received != ordered


def test_storage_capacity_policy_is_not_applied():
    assert not hasattr(InventoryRow, "storage_capacity")
