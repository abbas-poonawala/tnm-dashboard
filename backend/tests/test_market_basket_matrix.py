from test_market_basket import _affinity, _snapshot


def test_cooccurrence_matrix_is_symmetric_with_item_frequency_diagonal():
    result = _affinity(
        _snapshot([[("A", "1"), ("B", "1"), ("C", "1")]] * 2),
        min_bills=2,
    )

    assert result["co_occurrence"] == {
        "items": ["A", "B", "C"],
        "matrix": [
            [2, 2, 2],
            [2, 2, 2],
            [2, 2, 2],
        ],
        "truncated": False,
        "excluded_item_count": 0,
    }


def test_cooccurrence_matrix_respects_pair_search_filter():
    result = _affinity(
        _snapshot([
            [("A", "1"), ("B", "1")],
            [("A", "1"), ("B", "1")],
            [("B", "1"), ("C", "1")],
            [("B", "1"), ("C", "1")],
            [("A", "1"), ("C", "1")],
            [("A", "1"), ("C", "1")],
        ]),
        search="b",
        min_bills=2,
    )

    matrix = result["co_occurrence"]
    assert matrix["items"] == ["A", "B", "C"]
    assert matrix["matrix"] == [
        [4, 2, 0],
        [2, 4, 2],
        [0, 2, 4],
    ]


def test_cooccurrence_matrix_caps_items_at_thirty_and_reports_truncation():
    baskets = []
    for index in range(31):
        pair = [(f"Item {index:02d} A", "1"), (f"Item {index:02d} B", "1")]
        baskets.extend([pair, pair])
    result = _affinity(_snapshot(baskets), min_bills=2)

    matrix = result["co_occurrence"]
    assert matrix["truncated"] is True
    assert matrix["excluded_item_count"] == 32
    assert len(matrix["items"]) == 30
    assert len(matrix["matrix"]) == 30
    assert all(len(row) == 30 for row in matrix["matrix"])
    assert matrix["items"][:2] == ["Item 00 A", "Item 00 B"]
    assert matrix["matrix"][0][0] == 2
    assert matrix["matrix"][0][1] == 2
    assert matrix["matrix"][0][2] == 0


def test_cooccurrence_matrix_is_empty_without_qualifying_pairs():
    result = _affinity(_snapshot([[("A", "1"), ("B", "1")]]), min_bills=2)

    assert result["co_occurrence"] == {
        "items": [],
        "matrix": [],
        "truncated": False,
        "excluded_item_count": 0,
    }
