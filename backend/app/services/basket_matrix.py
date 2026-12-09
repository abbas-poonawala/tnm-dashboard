"""Top-item co-occurrence matrices for market-basket responses."""
from collections import Counter
from typing import Any

MAX_CO_OCCURRENCE_ITEMS = 30


def build_cooccurrence_matrix(
    pair_counts: Counter[tuple[str, str]],
    single_counts: Counter[str],
    display_items: dict[str, str],
    search: str | None,
) -> dict[str, Any]:
    filtered_pairs = {
        pair: count for pair, count in pair_counts.items()
        if not search or any(
            search in display_items[item].casefold() for item in pair
        )
    }
    candidates = {item for pair in filtered_pairs for item in pair}
    ranked = sorted(
        candidates,
        key=lambda item: (
            -single_counts[item],
            display_items[item].casefold(),
            item,
        ),
    )[:MAX_CO_OCCURRENCE_ITEMS]
    matrix = []
    for left in ranked:
        row = []
        for right in ranked:
            if left == right:
                row.append(single_counts[left])
            else:
                row.append(filtered_pairs.get(tuple(sorted((left, right))), 0))
        matrix.append(row)
    return {
        "items": [display_items[item] for item in ranked],
        "matrix": matrix,
        "truncated": len(candidates) > MAX_CO_OCCURRENCE_ITEMS,
        "excluded_item_count": max(0, len(candidates) - len(ranked)),
    }
