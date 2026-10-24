from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class InventoryRow:
    source: str
    category: str
    subcategory: str
    article: str
    shade: str
    variant: str
    unit: str
    pack_size: str
    quantity: float

    def as_dict(self) -> dict[str, object]:
        return {
            "Source": self.source,
            "Category": self.category,
            "Subcategory": self.subcategory,
            "Article": self.article,
            "Shade": self.shade,
            "Variant": self.variant,
            "Unit": self.unit,
            "Pack size": self.pack_size,
            "Quantity": self.quantity,
        }


@dataclass(frozen=True)
class InventoryResult:
    rows: list[InventoryRow]
    sources: list[str]
    errors: list[str]
