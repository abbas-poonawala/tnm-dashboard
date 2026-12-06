from datetime import date, datetime, timezone
from unittest.mock import patch

from app.data.schemas import DataSnapshot
from app.services.market_basket import get_product_affinity


def _record(**values):
    return {
        key.casefold().replace(" ", "").replace("/", ""): value
        for key, value in values.items()
    }


def _snapshot(bill_items, catalog=None, dates=None):
    bills = [
        _record(
            **{
                "Bill No": str(index + 1),
                "Date": dates[index] if dates else "01/12/2026",
            }
        )
        for index in range(len(bill_items))
    ]
    lines = []
    for bill, items in zip(bills, bill_items):
        for entry in items:
            item, shade = entry[:2]
            quantity = entry[2] if len(entry) > 2 else 1
            lines.append((
                bill,
                _record(
                    Item=item,
                    **{"Shade / Variant": shade, "Qty": quantity},
                ),
            ))
    return DataSnapshot(
        catalog={"products": catalog or []},
        sales={"records": {"Bills": bills}, "matched_bill_lines": lines},
        suppliers={},
        registry=[],
        loaded_at=datetime.now(timezone.utc),
        request_count=0,
        request_counts={},
    )


def _affinity(snapshot, **kwargs):
    class Cache:
        def get(self):
            return snapshot

    with patch("app.services.market_basket.get_data_cache", return_value=Cache()):
        return get_product_affinity(**kwargs)


def _pair_result(bill_items):
    result = _affinity(
        _snapshot(bill_items),
        combination_type="popular_pairs",
        min_bills=2,
    )
    return result, next(
        row for row in result["combinations"]
        if set(row["items"]) == {"Dewdrop", "Crochet Hooks"}
    )


def test_same_article_and_shade_repeated_in_a_bill_counts_once():
    result = _affinity(
        _snapshot([
            [("Dewdrop", "57"), ("Dewdrop", "57"), ("Crochet Hooks", "3mm")],
            [("Dewdrop", "57"), ("Crochet Hooks", "3mm")],
        ]),
        min_bills=2,
    )

    pair = result["combinations"][0]
    assert pair["items"] == ["Crochet Hooks", "Dewdrop"]
    assert pair["count"] == 2
    assert len(result["combinations"]) == 1


def test_same_article_with_different_shades_has_one_identity_and_shade_details():
    _, pair = _pair_result([
        [("Dewdrop", "57"), ("Dewdrop", "26"), ("Crochet Hooks", "3mm")],
        [("Dewdrop", "57"), ("Crochet Hooks", "3mm")],
    ])

    dewdrop = next(detail for detail in pair["item_details"] if detail["item"] == "Dewdrop")
    assert pair["items"] == ["Crochet Hooks", "Dewdrop"]
    assert dewdrop["shades"] == ["26", "57"]


def test_different_articles_sharing_a_shade_remain_distinct():
    result = _affinity(
        _snapshot([
            [("Dewdrop", "Blue"), ("Crochet Hooks", "Blue")],
            [("Dewdrop", "Blue"), ("Crochet Hooks", "Blue")],
        ]),
        min_bills=2,
    )

    assert len(result["combinations"]) == 1
    assert result["combinations"][0]["items"] == ["Crochet Hooks", "Dewdrop"]


def test_quantity_does_not_create_additional_article_purchases():
    result = _affinity(
        _snapshot([
            [("Dewdrop", "57", 12), ("Crochet Hooks", "3mm", 3)],
            [("Dewdrop", "57", 1), ("Crochet Hooks", "3mm", 1)],
        ]),
        min_bills=2,
    )

    assert result["combinations"][0]["count"] == 2


def test_different_articles_in_a_bill_create_a_combination():
    result = _affinity(
        _snapshot([[("A", "1"), ("B", "1")]] * 2),
        min_bills=2,
    )

    assert result["combinations"][0]["items"] == ["A", "B"]
    assert result["recommendations"] == [
        {"product": "A", "suggested_product": "B", "count": 2},
        {"product": "B", "suggested_product": "A", "count": 2},
    ]


def test_duplicate_bill_numbers_are_excluded_using_normalized_identity():
    first = _record(**{"Bill No": "B-1", "Date": "01/12/2026"})
    duplicate = _record(**{"Bill No": " b 1 ", "Date": "02/12/2026"})
    third = _record(**{"Bill No": "B-2", "Date": "03/12/2026"})
    snapshot = DataSnapshot(
        catalog={"products": []},
        sales={
            "records": {"Bills": [first, duplicate, third]},
            "matched_bill_lines": [
                (first, _record(Item="A")),
                (first, _record(Item="B")),
                (duplicate, _record(Item="A")),
                (duplicate, _record(Item="B")),
                (third, _record(Item="A")),
                (third, _record(Item="B")),
            ],
        },
        suppliers={},
        registry=[],
        loaded_at=datetime.now(timezone.utc),
        request_count=0,
        request_counts={},
    )

    result = _affinity(snapshot, min_bills=2)

    assert result["summary"]["bill_count"] == 1
    assert result["summary"]["excluded_duplicate_bill_numbers"] == 1
    assert result["combinations"] == []


def test_repeated_lines_do_not_duplicate_a_combination():
    result = _affinity(
        _snapshot([
            [("A", "1"), ("A", "1"), ("B", "1"), ("B", "2")],
            [("A", "1"), ("B", "1")],
        ]),
        min_bills=2,
    )

    assert len(result["combinations"]) == 1
    assert result["combinations"][0]["count"] == 2


def test_date_filter_applies_to_the_bill_date():
    result = _affinity(
        _snapshot(
            [
                [("A", "1"), ("B", "1")],
                [("A", "1"), ("B", "1")],
                [("A", "1"), ("B", "1")],
            ],
            dates=["01/12/2026", "02/12/2026", "03/12/2026"],
        ),
        start_date=date(2026, 12, 2),
        end_date=date(2026, 12, 3),
        min_bills=2,
    )

    assert result["summary"]["bill_count"] == 2
    assert result["combinations"][0]["count"] == 2


def test_minimum_bill_threshold_and_product_search_filter_results():
    snapshot = _snapshot([
        [("A", "1"), ("B", "1")],
        [("A", "1"), ("B", "1")],
        [("A", "1"), ("C", "1")],
    ])

    assert _affinity(snapshot, min_bills=3)["combinations"] == []
    filtered = _affinity(snapshot, search="b", min_bills=2)
    assert [row["items"] for row in filtered["combinations"]] == [["A", "B"]]
    assert all(
        "support" not in row and "confidence" not in row and "lift" not in row
        for row in filtered["combinations"]
    )


def test_combination_types_and_ordering_are_deterministic():
    snapshot = _snapshot([
        [("A", "1"), ("B", "1"), ("C", "1")],
        [("A", "1"), ("B", "1"), ("C", "1")],
    ])

    pairs = _affinity(snapshot, combination_type="popular_pairs", min_bills=2)
    groups = _affinity(snapshot, combination_type="groups_of_3", min_bills=2)
    all_groups = _affinity(snapshot, combination_type="all", min_bills=2)

    assert [row["items"] for row in pairs["combinations"]] == [
        ["A", "B"],
        ["A", "C"],
        ["B", "C"],
    ]
    assert [row["items"] for row in groups["combinations"]] == [["A", "B", "C"]]
    assert len(all_groups["combinations"]) == 4
    assert _affinity(snapshot, combination_type="all", min_bills=2)["combinations"] == all_groups["combinations"]


def test_repeated_request_with_same_data_is_served_from_cache():
    snapshot = _snapshot([[("A", "1"), ("B", "1")]] * 3)
    first = _affinity(snapshot)

    assert _affinity(snapshot) is first


def test_search_matches_article_identity_and_not_shade():
    snapshot = _snapshot([
        [("Dewdrop", "57"), ("Hooks", "Blue")],
        [("Dewdrop", "26"), ("Hooks", "Red")],
    ])

    result = _affinity(snapshot, search="Blue", min_bills=2)

    assert result["combinations"] == []
