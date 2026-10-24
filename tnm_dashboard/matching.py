from __future__ import annotations

from dataclasses import dataclass

from .models import InventoryRow
from .normalization import normalize


@dataclass(frozen=True)
class MatchResult:
    matches: list[InventoryRow]
    ambiguous: bool


def match_product(rows: list[InventoryRow], candidate: InventoryRow) -> MatchResult:
    fields = ("category", "subcategory", "article", "shade", "variant", "unit", "pack_size")
    matches = [
        row for row in rows
        if all(normalize(getattr(row, field)) == normalize(getattr(candidate, field)) for field in fields)
    ]
    return MatchResult(matches=matches, ambiguous=len(matches) > 1)
