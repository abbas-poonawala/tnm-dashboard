from datetime import date, datetime, timezone
from unittest.mock import patch

from app.data.schemas import DataSnapshot
from app.services.market_basket import get_product_affinity


def _record(**values):
    return {key.casefold().replace(" ", "").replace("/", ""): value for key, value in values.items()}


def test_product_affinity_counts_unique_items_per_bill_and_builds_rules():
    bills = [
        _record(**{"Bill No": "1", "Date": "01/12/2026"}),
        _record(**{"Bill No": "2", "Date": "02/12/2026"}),
        _record(**{"Bill No": "3", "Date": "03/12/2026"}),
    ]
    lines = []
    for bill, items in ((bills[0], ["Jeans", "Shirt", "Jeans"]), (bills[1], ["Jeans", "Shirt"]), (bills[2], ["Jeans"])):
        for item in items:
            lines.append((bill, _record(Item=item, **{"Shade / Variant": "Blue"})))
    snapshot = DataSnapshot(
        catalog={"products": [
            {"item": "Jeans", "shade": "Blue", "category": "Bottoms"},
            {"item": "Shirt", "shade": "Blue", "category": "Tops"},
        ]},
        sales={"records": {"Bills": bills}, "matched_bill_lines": lines},
        suppliers={}, registry=[], loaded_at=datetime.now(timezone.utc),
        request_count=0, request_counts={},
    )

    class Cache:
        def get(self):
            return snapshot

    with patch("app.services.market_basket.get_data_cache", return_value=Cache()):
        result = get_product_affinity(
            date(2026, 12, 1), date(2026, 12, 31),
            mode="product", min_support=0.1, min_confidence=0.1,
            min_lift=0.5, max_items=3, min_bills=2,
        )

    pair = next(row for row in result["combinations"] if row["items"] == ["Jeans", "Shirt"])
    assert pair["count"] == 2
    assert pair["support"] == 0.6667
    assert any(row["from"] == ["Jeans"] and row["to"] == ["Shirt"] for row in result["rules"])


def _snapshot(bill_items, catalog=None):
    bills = [_record(**{"Bill No": str(i), "Date": "01/12/2026"}) for i in range(len(bill_items))]
    lines = [
        (bill, _record(Item=item, **{"Shade / Variant": shade}))
        for bill, items in zip(bills, bill_items)
        for item, shade in items
    ]
    return DataSnapshot(
        catalog={"products": catalog or []},
        sales={"records": {"Bills": bills}, "matched_bill_lines": lines},
        suppliers={}, registry=[], loaded_at=datetime.now(timezone.utc),
        request_count=0, request_counts={},
    )


def _affinity(snapshot, **kwargs):
    class Cache:
        def get(self):
            return snapshot

    with patch("app.services.market_basket.get_data_cache", return_value=Cache()):
        return get_product_affinity(**kwargs)


def test_minimum_bills_hides_pairs_seen_too_rarely():
    bills = [[("A", "1"), ("B", "1")]] * 2 + [[("A", "1")]] * 3
    snapshot = _snapshot(bills)
    assert _affinity(snapshot, mode="product", min_support=0.0, min_bills=2)["combinations"]
    assert _affinity(snapshot, mode="product", min_support=0.0, min_bills=3)["combinations"] == []


def test_spelling_and_case_variants_count_as_one_product():
    bills = [
        [("Jeans", "Blue"), ("Shirt", "Red")],
        [("jeans ", "blue"), ("SHIRT", "red")],
        [("Jeans", "Blue"), ("Shirt", "Red")],
    ]
    catalog = [{"item": "Jeans", "shade": "Blue", "category": "Bottoms"}]
    result = _affinity(_snapshot(bills, catalog), mode="product", min_support=0.0, min_bills=3)
    pair = result["combinations"][0]
    assert pair["items"] == ["Jeans", "Shirt"] and pair["count"] == 3


def test_repeat_request_with_same_data_is_served_from_cache():
    snapshot = _snapshot([[("A", "1"), ("B", "1")]] * 3)
    first = _affinity(snapshot, mode="product", min_support=0.0)
    assert _affinity(snapshot, mode="product", min_support=0.0) is first


def test_larger_groups_are_found_without_a_candidate_scan():
    bills = [[("A", "1"), ("B", "1"), ("C", "1")]] * 4
    result = _affinity(_snapshot(bills), mode="product", min_support=0.0, max_items=3)
    assert any(row["items"] == ["A", "B", "C"] and row["count"] == 4 for row in result["combinations"])
    assert result["summary"]["truncated"] is False
