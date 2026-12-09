"""Deterministic market-basket analytics over validated bill line data."""
from collections import Counter, OrderedDict, defaultdict
from datetime import date, datetime
from decimal import Decimal
from itertools import combinations
from math import comb
from threading import Lock
from typing import Any

from app.data.cache import get_data_cache
from app.data.parser import (
    normalise_item,
    normalise_header,
    parse_decimal,
    parse_indian_date,
    parse_sheet_datetime,
)
from app.services.basket_matrix import build_cooccurrence_matrix
from app.services.sales import sales_record_value

MIN_BILLS_FLOOR = 2
DEFAULT_MIN_BILLS = 3
# Guards that keep one request from using unbounded CPU or memory.
MAX_CANDIDATES_PER_LEVEL = 20_000
MAX_COMBINATIONS_PER_BILL = 5_000

_CACHE_SIZE = 32
_cache: "OrderedDict[tuple, dict[str, Any]]" = OrderedDict()
_cache_lock = Lock()


def _clean(value: Any) -> str:
    return " ".join(str(value or "").split())


def _date_range(start_date: date | None, end_date: date | None) -> dict[str, str | None]:
    return {
        "start_date": start_date.isoformat() if start_date else None,
        "end_date": end_date.isoformat() if end_date else None,
    }


def _count_groups(
    baskets: list[frozenset[str]],
    size: int,
    allowed: set[str],
    candidates: set[tuple[str, ...]] | None,
    skipped_bills: set[int],
) -> Counter[tuple[str, ...]]:
    """Count each group of `size` items found in a basket.

    Only groups made from `allowed` items are counted. When `candidates` is
    given, only those exact groups are counted. Counting walks each basket's
    own combinations, so the work grows with basket size, not with the number
    of candidate groups.
    """
    counts: Counter[tuple[str, ...]] = Counter()
    for index, basket in enumerate(baskets):
        tokens = sorted(token for token in basket if token in allowed)
        if len(tokens) < size:
            continue
        if comb(len(tokens), size) > MAX_COMBINATIONS_PER_BILL:
            skipped_bills.add(index)
            continue
        for group in combinations(tokens, size):
            if candidates is None or group in candidates:
                counts[group] += 1
    return counts


def _next_candidates(
    previous: set[tuple[str, ...]],
    size: int,
) -> set[tuple[str, ...]]:
    """Apriori join step: extend frequent groups that share all but the last item."""
    tails_by_prefix: dict[tuple[str, ...], list[str]] = defaultdict(list)
    for group in sorted(previous):
        tails_by_prefix[group[:-1]].append(group[-1])

    candidates: set[tuple[str, ...]] = set()
    for prefix, tails in tails_by_prefix.items():
        for index, left in enumerate(tails):
            for right in tails[index + 1:]:
                candidate = prefix + (left, right)
                if all(
                    subset in previous
                    for subset in combinations(candidate, size - 1)
                ):
                    candidates.add(candidate)
                    if len(candidates) > MAX_CANDIDATES_PER_LEVEL:
                        return candidates
    return candidates


def get_product_affinity(
    start_date: date | None = None,
    end_date: date | None = None,
    combination_type: str = "popular_pairs",
    search: str | None = None,
    min_bills: int = DEFAULT_MIN_BILLS,
) -> dict[str, Any]:
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must be on or before end_date.")
    if combination_type not in {"popular_pairs", "groups_of_3", "all"}:
        raise ValueError("Unsupported combination type.")
    if min_bills < MIN_BILLS_FLOOR:
        raise ValueError(f"min_bills must be at least {MIN_BILLS_FLOOR}.")
    search = _clean(search).casefold() or None

    snapshot = get_data_cache().get()
    cache_key = (
        id(snapshot), snapshot.loaded_at, start_date, end_date,
        combination_type, search, min_bills,
    )
    with _cache_lock:
        cached = _cache.get(cache_key)
        if cached is not None:
            _cache.move_to_end(cache_key)
            return cached

    result = _compute_affinity(
        snapshot, start_date, end_date, combination_type, search, min_bills,
    )
    with _cache_lock:
        _cache[cache_key] = result
        while len(_cache) > _CACHE_SIZE:
            _cache.popitem(last=False)
    return result


def _compute_affinity(
    snapshot: Any,
    start_date: date | None,
    end_date: date | None,
    combination_type: str,
    search: str | None,
    min_bills: int,
) -> dict[str, Any]:
    sales = snapshot.sales
    bills = sales["records"]["Bills"]
    lines_by_bill: dict[str, set[str]] = defaultdict(set)
    bill_by_key: dict[str, dict[str, Any]] = {}
    duplicate_numbers = Counter(
        normalise_header(sales_record_value(b, "Bill No"))
        for b in bills
        if normalise_header(sales_record_value(b, "Bill No"))
    )
    excluded_duplicates = sum(1 for count in duplicate_numbers.values() if count > 1)
    for bill in bills:
        bill_key = normalise_header(sales_record_value(bill, "Bill No"))
        if not bill_key or duplicate_numbers[bill_key] != 1:
            continue
        bill_date = parse_indian_date(sales_record_value(bill, "Date"))
        if bill_date is None and (start_date or end_date):
            continue
        if bill_date and (
            (start_date and bill_date < start_date)
            or (end_date and bill_date > end_date)
        ):
            continue
        bill_by_key[bill_key] = bill

    catalog = snapshot.catalog["products"]
    display_items: dict[str, str] = {}
    for product in catalog:
        item_key = normalise_item(product.get("item"))
        if item_key:
            display_items.setdefault(item_key, _clean(product.get("item")))

    shades_by_item: dict[str, set[str]] = defaultdict(set)
    for bill, line in sales["matched_bill_lines"]:
        bill_key = normalise_header(sales_record_value(bill, "Bill No"))
        if bill_key not in bill_by_key:
            continue
        item = _clean(sales_record_value(line, "Item"))
        item_key = normalise_item(item)
        if not item_key:
            continue
        display_items.setdefault(item_key, item)
        lines_by_bill[bill_key].add(item_key)
        shade = _clean(sales_record_value(line, "Shade / Variant"))
        if shade:
            shades_by_item[item_key].add(shade)

    baskets = [
        frozenset(tokens)
        for tokens in lines_by_bill.values()
        if tokens
    ]
    transaction_count = len(baskets)
    sizes_to_return = {
        "popular_pairs": {2},
        "groups_of_3": {3},
        "all": {2, 3, 4, 5},
    }[combination_type]
    max_size = max(sizes_to_return)
    summary: dict[str, Any] = {
        "bill_count": transaction_count,
        "combination_count": 0,
        "recommendation_count": 0,
        "excluded_duplicate_bill_numbers": excluded_duplicates,
        "minimum_bills": min_bills,
        "skipped_large_bills": 0,
        "truncated": False,
    }
    if transaction_count == 0:
        return {
            "status": "completed", "date_range": _date_range(start_date, end_date),
            "combination_type": combination_type, "summary": summary,
            "combinations": [], "recommendations": [],
            "co_occurrence": {
                "items": [], "matrix": [], "truncated": False,
                "excluded_item_count": 0,
            },
        }

    minimum_count = summary["minimum_bills"]
    singles = Counter(token for basket in baskets for token in basket)
    frequent_singles = {
        token for token, count in singles.items() if count >= minimum_count
    }
    counts_by_size: dict[int, Counter[tuple[str, ...]]] = {}
    skipped_bills: set[int] = set()
    previous: set[tuple[str, ...]] = set()

    for size in range(2, max_size + 1):
        if size == 2:
            counts = _count_groups(baskets, 2, frequent_singles, None, skipped_bills)
        else:
            candidates = _next_candidates(previous, size)
            if not candidates:
                break
            if len(candidates) > MAX_CANDIDATES_PER_LEVEL:
                summary["truncated"] = True
                break
            allowed = {token for group in candidates for token in group}
            counts = _count_groups(baskets, size, allowed, candidates, skipped_bills)
        frequent = {
            group: count for group, count in counts.items() if count >= minimum_count
        }
        if not frequent:
            break
        counts_by_size[size] = Counter(frequent)
        previous = set(frequent)

    def matches_search(item_keys: tuple[str, ...]) -> bool:
        return not search or any(
            search in display_items[item_key].casefold()
            for item_key in item_keys
        )

    combinations_out = []
    for size in sorted(sizes_to_return):
        for group, count in counts_by_size.get(size, {}).items():
            if not matches_search(group):
                continue
            combinations_out.append({
                "items": [display_items[item_key] for item_key in group],
                "item_details": [
                    {
                        "item": display_items[item_key],
                        "shades": sorted(
                            shades_by_item[item_key],
                            key=lambda shade: (shade.casefold(), shade),
                        ),
                    }
                    for item_key in group
                ],
                "count": count,
            })
    combinations_out.sort(key=lambda row: (
        -row["count"],
        len(row["items"]),
        tuple(item.casefold() for item in row["items"]),
    ))

    recommendations = []
    for group, count in counts_by_size.get(2, {}).items():
        left, right = group
        if matches_search(group):
            # Groups are sorted by normalized article identity. Emit one
            # stable direction so a pair cannot inflate recommendation counts.
            recommendations.append({
                "product": display_items[left],
                "suggested_product": display_items[right],
                "count": count,
            })
    recommendations.sort(key=lambda row: (
        -row["count"],
        row["product"].casefold(),
        row["suggested_product"].casefold(),
    ))

    summary["combination_count"] = len(combinations_out)
    summary["recommendation_count"] = len(recommendations)
    summary["skipped_large_bills"] = len(skipped_bills)
    co_occurrence = build_cooccurrence_matrix(
        counts_by_size.get(2, Counter()), singles, display_items, search,
    )
    return {
        "status": "completed",
        "date_range": _date_range(start_date, end_date),
        "combination_type": combination_type,
        "summary": summary,
        "combinations": combinations_out[:200],
        "recommendations": recommendations[:200],
        "co_occurrence": co_occurrence,
    }


def _field(row: dict[str, Any], *names: str) -> Any:
    for name in names:
        key = "".join(ch for ch in name.casefold() if ch.isalnum())
        if key in row and str(row[key]).strip():
            return row[key]
    return None


def get_incoming_stock(
    start_date: date | None = None,
    end_date: date | None = None,
) -> dict[str, Any]:
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must be on or before end_date.")
    snapshot = get_data_cache().get()
    records = []
    total_units = Decimal("0")
    unparseable_dates = 0

    for row in snapshot.incoming_log:
        raw_date = _field(row, "Timestamp", "Date", "Received At")
        received_at = parse_sheet_datetime(raw_date)
        if received_at is None:
            unparseable_dates += 1
        if start_date or end_date:
            if received_at is None:
                continue
            received_on = received_at.date()
            if (start_date and received_on < start_date) or (
                end_date and received_on > end_date
            ):
                continue

        quantity = parse_decimal(_field(row, "Qty", "Quantity", "Received Qty", "Units"))
        if quantity is not None:
            total_units += quantity
        records.append({
            "date": str(raw_date or "—"),
            "item": str(_field(row, "Item", "Product", "Article") or "Unspecified item"),
            "shade": str(_field(row, "Shade / Variant", "Shade", "Variant") or "—"),
            "quantity": str(quantity) if quantity is not None else None,
            "stock_before": _field(row, "Old Stock", "Stock Before", "Before Stock"),
            "stock_after": _field(row, "New Stock", "Stock After", "After Stock"),
            "source_row": row.get("_row"),
            "_sort": (received_at or datetime.min, row.get("_row") or 0),
        })

    # Newest first, by the parsed time, not by the text of the date.
    records.sort(key=lambda entry: entry["_sort"], reverse=True)
    for entry in records:
        del entry["_sort"]

    return {
        "status": "completed",
        "available": bool(snapshot.incoming_log),
        "total": len(records),
        "summary": {
            "received_units": float(total_units),
            "unparseable_dates": unparseable_dates,
        },
        "records": records[:500],
        "note": None if snapshot.incoming_log else "Incoming Log tab was not found or contains no rows.",
    }
