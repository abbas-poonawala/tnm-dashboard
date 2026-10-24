from __future__ import annotations

from .models import InventoryRow


def demo_rows() -> list[InventoryRow]:
    return [
        InventoryRow("Demo Store", "Yarn", "Wool", "Classic", "Red", "4 ply", "balls", "50g", 42),
        InventoryRow("Demo Loft", "Yarn", "Wool", "Classic", "Red", "4 ply", "balls", "50g", 18),
        InventoryRow("Demo Godown", "Yarn", "Wool", "Classic", "Red", "4 ply", "balls", "50g", 60),
        InventoryRow("Demo Store", "Yarn", "Cotton", "Everyday", "Blue", "2 ply", "balls", "100g", 12),
    ]
