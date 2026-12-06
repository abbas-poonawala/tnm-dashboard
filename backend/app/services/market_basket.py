"""Deterministic market-basket analytics over validated bill line data."""
from collections import Counter, OrderedDict, defaultdict
from datetime import date, datetime
from decimal import Decimal
from itertools import combinations
from math import ceil, comb
from threading import Lock
from typing import Any

from app.data.cache import get_data_cache
from app.data.parser import (
    normalise_item,
    normalise_shade,
    parse_decimal,
    parse_indian_date,
    parse_sheet_datetime,
)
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


def _label(item: str, shade: str, category: str, mode: str) -> str:
    if mode == "product":
        return item
    if mode == "shade":
        return shade or "Unspecified shade"
    if mode == "category_shade":
        return f"{category} — {shade or 'Unspecified shade'}"
    return f"{item} — {shade or 'Unspecified shade'}"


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
    mode: str = "product_shade",
    min_support: float = 0.01,
    min_confidence: float = 0.1,
    min_lift: float = 1.0,
    max_items: int = 4,
    min_bills: int = DEFAULT_MIN_BILLS,
) -> dict[str, Any]:
    if start_date and end_date and start_date > end_date:
        raise ValueError("start_date must be on or before end_date.")
    if mode not in {"product", "product_shade", "shade", "category_shade"}:
        raise ValueError("Unsupported basket mode.")
    if min_bills < MIN_BILLS_FLOOR:
        raise ValueError(f"min_bills must be at least {MIN_BILLS_FLOOR}.")

    snapshot = get_data_cache().get()
    cache_key = (
        id(snapshot), snapshot.loaded_at, start_date, end_date, mode,
        min_support, min_confidence, min_lift, max_items, min_bills,
    )
    with _cache_lock:
        cached = _cache.get(cache_key)
        if cached is not None:
            _cache.move_to_end(cache_key)
            return cached

    result = _compute_affinity(
        snapshot, start_date, end_date, mode,
        min_support, min_confidence, min_lift, max_items, min_bills,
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
    mode: str,
    min_support: float,
    min_confidence: float,
    min_lift: float,
    max_items: int,
    min_bills: int,
) -> dict[str, Any]:
    sales = snapshot.sales
    bills = sales["records"]["Bills"]
    lines_by_bill: dict[str, list[str]] = defaultdict(list)
    bill_by_key: dict[str, dict[str, Any]] = {}
    duplicate_numbers = Counter(
        str(sales_record_value(b, "Bill No") or "").strip()
        for b in bills
        if str(sales_record_value(b, "Bill No") or "").strip()
    )
    excluded_duplicates = sum(1 for count in duplicate_numbers.values() if count > 1)
    for bill in bills:
        bill_no = str(sales_record_value(bill, "Bill No") or "").strip()
        if not bill_no or duplicate_numbers[bill_no] != 1:
            continue
        bill_date = parse_indian_date(sales_record_value(bill, "Date"))
        if bill_date is None and (start_date or end_date):
            continue
        if bill_date and (
            (start_date and bill_date < start_date)
            or (end_date and bill_date > end_date)
        ):
            continue
        bill_by_key[bill_no] = bill

    catalog = snapshot.catalog["products"]
    catalog_index: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    # Spelling in the catalogue wins; otherwise the first spelling seen is used,
    # so "Jeans" and "jeans " count as the same product.
    display_items: dict[str, str] = {}
    display_shades: dict[str, str] = {}
    for product in catalog:
        item_key = normalise_item(product.get("item"))
        shade_key = normalise_shade(product.get("shade"))
        catalog_index[(item_key, shade_key)].append(product)
        display_items.setdefault(item_key, _clean(product.get("item")))
        display_shades.setdefault(shade_key, _clean(product.get("shade")))

    for bill, line in sales["matched_bill_lines"]:
        bill_no = str(sales_record_value(bill, "Bill No") or "").strip()
        if bill_no not in bill_by_key:
            continue
        item = str(sales_record_value(line, "Item") or "")
        shade = str(sales_record_value(line, "Shade / Variant") or "")
        item_key = normalise_item(item)
        shade_key = normalise_shade(shade)
        matches = catalog_index.get((item_key, shade_key), [])
        category = (
            str(matches[0].get("category") or "Unassigned")
            if len(matches) == 1
            else "Unassigned"
        )
        lines_by_bill[bill_no].append(_label(
            display_items.setdefault(item_key, _clean(item)),
            display_shades.setdefault(shade_key, _clean(shade)),
            category,
            mode,
        ))

    baskets = [frozenset(tokens) for tokens in lines_by_bill.values() if tokens]
    transaction_count = len(baskets)
    summary: dict[str, Any] = {
        "bill_count": transaction_count,
        "combination_count": 0,
        "rule_count": 0,
        "excluded_duplicate_bill_numbers": excluded_duplicates,
        "minimum_bills": max(min_bills, ceil(min_support * transaction_count)),
        "skipped_large_bills": 0,
        "truncated": False,
    }
    if transaction_count == 0:
        return {
            "status": "completed", "date_range": _date_range(start_date, end_date),
            "mode": mode, "summary": summary, "combinations": [], "rules": [],
        }

    minimum_count = summary["minimum_bills"]
    singles = Counter(token for basket in baskets for token in basket)
    frequent_singles = {
        token for token, count in singles.items() if count >= minimum_count
    }
    support_counts: Counter[tuple[str, ...]] = Counter()
    skipped_bills: set[int] = set()
    previous: set[tuple[str, ...]] = set()

    for size in range(2, min(max_items, 5) + 1):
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
        support_counts.update(frequent)
        previous = set(frequent)

    combinations_out = [
        {"items": list(group), "count": count, "support": round(count / transaction_count, 4)}
        for group, count in support_counts.items()
    ]
    combinations_out.sort(key=lambda row: (-row["count"], len(row["items"]), row["items"]))

    rules = []
    for group, count in support_counts.items():
        support = count / transaction_count
        for size in range(1, len(group)):
            for antecedent in combinations(group, size):
                consequent = tuple(item for item in group if item not in antecedent)
                antecedent_count = (
                    support_counts[antecedent] if len(antecedent) > 1 else singles[antecedent[0]]
                )
                consequent_count = (
                    support_counts[consequent] if len(consequent) > 1 else singles[consequent[0]]
                )
                confidence = count / antecedent_count if antecedent_count else 0
                consequent_support = consequent_count / transaction_count
                lift = confidence / consequent_support if consequent_support else 0
                if confidence >= min_confidence and lift >= min_lift:
                    rules.append({
                        "from": list(antecedent), "to": list(consequent), "count": count,
                        "support": round(support, 4), "confidence": round(confidence, 4),
                        "lift": round(lift, 3),
                    })
    rules.sort(key=lambda row: (-row["lift"], -row["confidence"], -row["count"]))

    summary["combination_count"] = len(combinations_out)
    summary["rule_count"] = len(rules)
    summary["skipped_large_bills"] = len(skipped_bills)
    return {
        "status": "completed",
        "date_range": _date_range(start_date, end_date),
        "mode": mode,
        "summary": summary,
        "combinations": combinations_out[:200],
        "rules": rules[:200],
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
