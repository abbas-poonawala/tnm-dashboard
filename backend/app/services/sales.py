
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal
from typing import Any

from app.data.parser import (
    is_blank as _is_blank,
    normalise_header,
    normalise_payment_mode,
    parse_decimal as _decimal,
    parse_indian_date,
    rows_to_records as _rows_to_records,
)

ZERO = Decimal("0")
TOLERANCE = Decimal("0.01")

SHEET_RANGES = {
    "Bills": "'Bills'!A1:J",
    "BillItems": "'BillItems'!A1:G",
    "Customers": "'Customers'!A1:I",
    "Profit": "'Profit'!A1:K",
}

EXPECTED_HEADERS = {
    "Bills": [
        "Bill No", "Customer ID", "Date", "Time", "Payment Mode",
        "Courier Charges", "GPay Charges", "Final Total",
        "Total Profit", "Last Updated",
    ],
    "BillItems": [
        "Bill No", "Item", "Shade / Variant", "Qty", "Price",
        "Profit", "Total",
    ],
    "Customers": [
        "Customer ID", "Customer Name", "Phone1", "Phone2",
        "First Visit", "Last Visit", "Expenditure", "Total Bills",
        "Points",
    ],
    "Profit": [
        "Item", "Shade / Variant", "Cost Price",
        "Cash Selling Price", "GPay Selling Price",
        "Cash Packet Price", "GPay Packet Price",
        "Cash Profit", "GPay Profit",
        "Cash Packet Profit", "GPay Packet Profit",
    ],
}


def _normalise(value: Any) -> str:
    return normalise_header(value)


def _money(value: Decimal | None) -> str | None:
    return str(value) if value is not None else None


def _value(record: dict[str, Any], header: str) -> Any:
    return record.get(_normalise(header), "")


def sales_record_value(record: dict[str, Any], header: str) -> Any:
    return _value(record, header)


def aggregate_sales_totals(
    bills: list[dict[str, Any]],
    items: list[dict[str, Any]],
    matched_bill_lines: list[tuple[dict[str, Any], dict[str, Any]]],
) -> dict[str, Any]:
    collected_revenue = ZERO
    product_revenue = ZERO
    recorded_profit_total = ZERO
    matched_product_revenue = ZERO
    bills_with_valid_totals = 0

    for bill in bills:
        amount = _decimal(_value(bill, "Final Total"))
        if amount is not None:
            collected_revenue += amount
            bills_with_valid_totals += 1

    for item in items:
        amount = _decimal(_value(item, "Total"))
        if amount is not None:
            product_revenue += amount

        profit = _decimal(_value(item, "Profit"))
        if profit is not None:
            recorded_profit_total += profit

    for _, item in matched_bill_lines:
        amount = _decimal(_value(item, "Total"))
        if amount is not None:
            matched_product_revenue += amount

    return {
        "collected_revenue": collected_revenue,
        "product_revenue_all_item_rows": product_revenue,
        "product_revenue_matched_bills": matched_product_revenue,
        "recorded_item_profit": recorded_profit_total,
        "bills_with_valid_final_totals": bills_with_valid_totals,
    }


def iter_matched_sales_lines(
    workspace: dict[str, Any],
) -> list[tuple[dict[str, Any], dict[str, Any]]]:
    return workspace["matched_bill_lines"]


def _header_check(
    actual: list[str],
    expected: list[str],
) -> dict[str, Any]:
    actual_normalised = {_normalise(value) for value in actual}

    missing = [
        header
        for header in expected
        if _normalise(header) not in actual_normalised
    ]

    return {
        "valid": not missing,
        "actual": actual,
        "missing_expected": missing,
    }


def _number_audit(
    records: list[dict[str, Any]],
    fields: list[str],
) -> dict[str, int]:
    return {
        field: sum(
            1
            for record in records
            if not _is_blank(_value(record, field))
            and _decimal(_value(record, field)) is None
        )
        for field in fields
    }


def _duplicate_count(values: list[str]) -> int:
    counts = Counter(value for value in values if value)
    return sum(count - 1 for count in counts.values() if count > 1)


def _make_issue(
    issue_type: str,
    severity: str,
    source_sheet: str,
    source_row: int | None,
    message: str,
    *,
    bill_no: str | None = None,
    expected: Any = None,
    actual: Any = None,
    difference: Decimal | None = None,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    issue = {
        "id": (
            f"{issue_type}:{source_sheet}:"
            f"{source_row if source_row is not None else 'multiple'}:"
            f"{_normalise(bill_no) if bill_no else 'none'}"
        ),
        "type": issue_type,
        "severity": severity,
        "source_sheet": source_sheet,
        "source_row": source_row,
        "bill_no": bill_no,
        "message": message,
        "expected": expected,
        "actual": actual,
        "difference": _money(difference),
    }

    if details:
        issue["details"] = details

    return issue


def _bill_reference(bill: dict[str, Any]) -> dict[str, Any]:
    """Safe bill reference for diagnostics; excludes customer information."""
    return {
        "bill_no": str(_value(bill, "Bill No") or "").strip() or None,
        "sheet_row": bill["_row"],
        "final_total": _money(_decimal(_value(bill, "Final Total"))),
    }


def build_sales_workspace(
    sheets: dict[str, list[list[Any]]],
) -> dict[str, Any]:
    parsed = {
        name: _rows_to_records(sheets[name])
        for name in SHEET_RANGES
    }

    headers = {
        name: parsed[name][0]
        for name in parsed
    }

    records = {
        name: parsed[name][1]
        for name in parsed
    }

    bills = records["Bills"]
    items = records["BillItems"]
    customers = records["Customers"]
    profit_rows = records["Profit"]

    header_checks = {
        name: _header_check(headers[name], EXPECTED_HEADERS[name])
        for name in EXPECTED_HEADERS
    }

    issues: list[dict[str, Any]] = []

    # Index Bills by normalised bill number.
    bills_by_key: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for bill in bills:
        bill_no = str(_value(bill, "Bill No") or "").strip()
        key = _normalise(bill_no)

        if not key:
            issues.append(_make_issue(
                "missing_bill_number",
                "critical",
                "Bills",
                bill["_row"],
                "Bills record has no Bill No.",
                actual=_value(bill, "Final Total"),
            ))
        else:
            bills_by_key[key].append(bill)

    # Duplicate bill numbers cannot be safely matched to item rows.
    duplicate_keys = {
        key
        for key, rows in bills_by_key.items()
        if len(rows) > 1
    }

    for key in duplicate_keys:
        rows = bills_by_key[key]
        bill_no = str(_value(rows[0], "Bill No")).strip()

        issues.append(_make_issue(
            "duplicate_bill_number",
            "critical",
            "Bills",
            rows[0]["_row"],
            f"Bill No {bill_no} occurs {len(rows)} times.",
            bill_no=bill_no,
            details={
                "affected_rows": [row["_row"] for row in rows]
            },
        ))

    # Index BillItems and collect orphan diagnostics.
    items_by_key: dict[str, list[dict[str, Any]]] = defaultdict(list)

    orphan_blank_items = []
    orphan_unknown_items = []
    orphan_item_details = []
    missing_item_bills = []
    missing_item_bill_details = []

    for item in items:
        bill_no = str(_value(item, "Bill No") or "").strip()
        key = _normalise(bill_no)

        if not key:
            orphan_blank_items.append(item)

            orphan_item_details.append({
                "sheet_row": item["_row"],
                "bill_no": None,
                "item": _value(item, "Item"),
                "shade": _value(item, "Shade / Variant"),
            })

            issues.append(_make_issue(
                "item_without_bill_number",
                "critical",
                "BillItems",
                item["_row"],
                "BillItems row has no Bill No.",
                expected="Bill No",
                actual=None,
                details={
                    "item": _value(item, "Item"),
                    "shade": _value(item, "Shade / Variant"),
                    "qty": _value(item, "Qty"),
                    "price": _value(item, "Price"),
                    "total": _value(item, "Total"),
                },
            ))
            continue

        if key not in bills_by_key:
            orphan_unknown_items.append(item)

            orphan_item_details.append({
                "sheet_row": item["_row"],
                "bill_no": bill_no,
                "item": _value(item, "Item"),
                "shade": _value(item, "Shade / Variant"),
            })

            issues.append(_make_issue(
                "item_references_unknown_bill",
                "critical",
                "BillItems",
                item["_row"],
                f"BillItems references Bill No {bill_no}, which is absent from Bills.",
                bill_no=bill_no,
            ))
            continue

        items_by_key[key].append(item)

    # Bill-level sales reconciliation.
    reconciliation_statuses = Counter()

    checked = 0
    residual_count = 0
    total_absolute_residual = ZERO
    maximum_absolute_residual = ZERO

    line_total_mismatches = []
    missing_final_total = 0
    missing_item_totals = 0

    for key, bill_rows in bills_by_key.items():
        if key in duplicate_keys:
            reconciliation_statuses["duplicate_bill_number"] += len(bill_rows)
            continue

        bill = bill_rows[0]
        bill_no = str(_value(bill, "Bill No")).strip()
        bill_items = items_by_key.get(key, [])

        if not bill_items:
            missing_item_bills.append(bill)
            missing_item_bill_details.append(_bill_reference(bill))

            reconciliation_statuses["missing_item_lines"] += 1

            issues.append(_make_issue(
                "bill_without_items",
                "critical",
                "Bills",
                bill["_row"],
                f"Bill No {bill_no} has no corresponding BillItems rows.",
                bill_no=bill_no,
                actual=_value(bill, "Final Total"),
            ))
            continue

        final_total = _decimal(_value(bill, "Final Total"))

        if final_total is None:
            missing_final_total += 1
            reconciliation_statuses["missing_final_total"] += 1

            issues.append(_make_issue(
                "missing_final_total",
                "critical",
                "Bills",
                bill["_row"],
                f"Bill No {bill_no} has no valid Final Total.",
                bill_no=bill_no,
            ))
            continue

        item_values = [
            _decimal(_value(item, "Total"))
            for item in bill_items
        ]

        if any(value is None for value in item_values):
            missing_item_totals += 1
            reconciliation_statuses["missing_item_totals"] += 1

            invalid_item = next(
                item
                for item, value in zip(bill_items, item_values)
                if value is None
            )

            issues.append(_make_issue(
                "missing_item_total",
                "warning",
                "BillItems",
                invalid_item["_row"],
                f"Bill No {bill_no} has one or more missing or invalid item totals.",
                bill_no=bill_no,
            ))
            continue

        item_total = sum(item_values, ZERO)

        # Confirmed business rule: blank bill-level charges mean zero.
        courier_raw = _value(bill, "Courier Charges")
        gpay_raw = _value(bill, "GPay Charges")

        courier = (
            ZERO if _is_blank(courier_raw) else _decimal(courier_raw)
        )
        gpay = (
            ZERO if _is_blank(gpay_raw) else _decimal(gpay_raw)
        )

        if courier is None or gpay is None:
            reconciliation_statuses["invalid_charge_value"] += 1

            issues.append(_make_issue(
                "invalid_bill_charge",
                "warning",
                "Bills",
                bill["_row"],
                f"Bill No {bill_no} has a non-numeric courier or GPay charge.",
                bill_no=bill_no,
            ))
            continue

        expected_total = item_total + courier + gpay
        difference = final_total - expected_total
        checked += 1

        if abs(difference) > TOLERANCE:
            residual_count += 1
            total_absolute_residual += abs(difference)

            maximum_absolute_residual = max(
                maximum_absolute_residual,
                abs(difference),
            )

            reconciliation_statuses["residual"] += 1

            issues.append(_make_issue(
                "bill_total_mismatch",
                "warning",
                "Bills",
                bill["_row"],
                f"Bill No {bill_no} does not reconcile.",
                bill_no=bill_no,
                expected=_money(expected_total),
                actual=_money(final_total),
                difference=difference,
                details={
                    "item_total": _money(item_total),
                    "courier_charges": _money(courier),
                    "gpay_charges": _money(gpay),
                    "bill_items_rows": [
                        item["_row"] for item in bill_items
                    ],
                },
            ))
        else:
            reconciliation_statuses["matched"] += 1

    # Compare recorded item totals against Qty x Price.
    # Never overwrite the recorded BillItems.Total.
    for item in items:
        qty = _decimal(_value(item, "Qty"))
        price = _decimal(_value(item, "Price"))
        total = _decimal(_value(item, "Total"))

        if qty is None or price is None or total is None:
            continue

        calculated = qty * price
        difference = total - calculated

        if abs(difference) > TOLERANCE:
            bill_no = str(_value(item, "Bill No") or "").strip()
            line_total_mismatches.append(item)

            issues.append(_make_issue(
                "item_total_mismatch",
                "warning",
                "BillItems",
                item["_row"],
                "Recorded item total differs from Qty multiplied by Price.",
                bill_no=bill_no or None,
                expected=_money(calculated),
                actual=_money(total),
                difference=difference,
                details={
                    "item": _value(item, "Item"),
                    "shade": _value(item, "Shade / Variant"),
                    "qty": _value(item, "Qty"),
                    "price": _value(item, "Price"),
                },
            ))

    # Profit reconciliation uses recorded transaction profit only.
    profit_checked = 0
    profit_mismatches = 0
    missing_bill_profit = 0
    missing_item_profit = 0

    for key, bill_rows in bills_by_key.items():
        if key in duplicate_keys:
            continue

        bill = bill_rows[0]
        bill_items = items_by_key.get(key, [])

        if not bill_items:
            continue

        bill_profit = _decimal(_value(bill, "Total Profit"))

        if bill_profit is None:
            missing_bill_profit += 1

            issues.append(_make_issue(
                "missing_bill_profit",
                "warning",
                "Bills",
                bill["_row"],
                "Bill has no valid Total Profit.",
                bill_no=str(_value(bill, "Bill No")).strip(),
            ))
            continue

        item_profits = [
            _decimal(_value(item, "Profit"))
            for item in bill_items
        ]

        if any(value is None for value in item_profits):
            missing_item_profit += 1

            invalid_item = next(
                item
                for item, value in zip(bill_items, item_profits)
                if value is None
            )

            issues.append(_make_issue(
                "missing_item_profit",
                "warning",
                "BillItems",
                invalid_item["_row"],
                "Bill has one or more missing or invalid item profit values.",
                bill_no=str(_value(bill, "Bill No")).strip(),
            ))
            continue

        calculated_profit = sum(item_profits, ZERO)
        difference = bill_profit - calculated_profit
        profit_checked += 1

        if abs(difference) > TOLERANCE:
            profit_mismatches += 1

            issues.append(_make_issue(
                "bill_profit_mismatch",
                "warning",
                "Bills",
                bill["_row"],
                "Bills.Total Profit differs from the sum of BillItems.Profit.",
                bill_no=str(_value(bill, "Bill No")).strip(),
                expected=_money(calculated_profit),
                actual=_money(bill_profit),
                difference=difference,
                details={
                    "bill_items_rows": [
                        item["_row"] for item in bill_items
                    ]
                },
            ))

    # Customer integrity checks.
    # Customer names, phone numbers and IDs are never returned by the audit.
    customer_rows_by_id: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for customer in customers:
        customer_id = _normalise(_value(customer, "Customer ID"))

        if not customer_id:
            issues.append(_make_issue(
                "missing_customer_id",
                "warning",
                "Customers",
                customer["_row"],
                "Customer record has no Customer ID.",
            ))
        else:
            customer_rows_by_id[customer_id].append(customer)

    duplicate_customer_ids = 0

    for customer_id, rows in customer_rows_by_id.items():
        if len(rows) > 1:
            duplicate_customer_ids += len(rows) - 1

            issues.append(_make_issue(
                "duplicate_customer_id",
                "warning",
                "Customers",
                rows[0]["_row"],
                "Customer ID appears more than once.",
                details={
                    "affected_rows": [row["_row"] for row in rows]
                },
            ))

    known_customer_ids = set(customer_rows_by_id)
    missing_bill_customer_ids = 0

    for bill in bills:
        customer_id_raw = _value(bill, "Customer ID")

        if _is_blank(customer_id_raw):
            missing_bill_customer_ids += 1
            continue

        customer_id = _normalise(customer_id_raw)

        if customer_id not in known_customer_ids:
            issues.append(_make_issue(
                "unknown_bill_customer",
                "warning",
                "Bills",
                bill["_row"],
                "Bill references a Customer ID not found in Customers.",
                bill_no=str(_value(bill, "Bill No") or "").strip() or None,
            ))

    # Current Profit reference checks.
    # This sheet is never used to recalculate historical transaction profit.
    profit_keys = []

    for row in profit_rows:
        item_name = _normalise(_value(row, "Item"))
        shade = _normalise(_value(row, "Shade / Variant"))

        if item_name or shade:
            profit_keys.append(f"{item_name}|{shade}")

    profit_counts = Counter(profit_keys)

    duplicate_profit_keys = {
        key
        for key, count in profit_counts.items()
        if count > 1
    }

    for key in duplicate_profit_keys:
        issues.append(_make_issue(
            "duplicate_profit_reference",
            "warning",
            "Profit",
            None,
            "Profit sheet contains a duplicate Item + Shade combination.",
            details={
                "normalised_item_shade_key": key
            },
        ))

    # Aggregate sales figures.
    matched_bill_lines = []
    for key, bill_items in items_by_key.items():
        bill_rows = bills_by_key[key]
        if key in duplicate_keys or len(bill_rows) != 1:
            continue
        matched_bill_lines.extend(
            (bill_rows[0], item)
            for item in bill_items
        )

    sales_totals = aggregate_sales_totals(
        bills,
        items,
        matched_bill_lines,
    )

    severity_counts = Counter(
        issue["severity"] for issue in issues
    )

    issue_type_counts = Counter(
        issue["type"] for issue in issues
    )

    return {
        "records": {
            "Bills": bills,
            "BillItems": items,
            "Customers": customers,
            "Profit": profit_rows,
        },
        "matched_bill_lines": matched_bill_lines,
        "headers": header_checks,
        "issues": issues,
        "diagnostics": {
            "bills_without_items": missing_item_bill_details,
            "orphan_bill_items": orphan_item_details,
        },
        "summary": {
            "status": "completed",
            "read_only": True,
            "record_counts": {
                "bills": len(bills),
                "bill_items": len(items),
                "customers": len(customers),
                "profit_reference_rows": len(profit_rows),
            },
            "issue_count": len(issues),
            "severity_counts": {
                "critical": severity_counts["critical"],
                "warning": severity_counts["warning"],
            },
            "issue_type_counts": dict(issue_type_counts),
            "sales": {
                "collected_revenue": _money(
                    sales_totals["collected_revenue"]
                ),
                "product_revenue_all_item_rows": _money(
                    sales_totals["product_revenue_all_item_rows"]
                ),
                "product_revenue_matched_bills": _money(
                    sales_totals["product_revenue_matched_bills"]
                ),
                "recorded_item_profit": _money(
                    sales_totals["recorded_item_profit"]
                ),
                "bills_with_valid_final_totals": (
                    sales_totals["bills_with_valid_final_totals"]
                ),
            },
            "reconciliation": {
                "checked": checked,
                "matched": reconciliation_statuses["matched"],
                "with_residual": residual_count,
                "not_comparable": (
                    reconciliation_statuses["missing_item_lines"]
                    + reconciliation_statuses["missing_final_total"]
                    + reconciliation_statuses["missing_item_totals"]
                    + reconciliation_statuses["duplicate_bill_number"]
                    + reconciliation_statuses["invalid_charge_value"]
                ),
                "total_absolute_residual": _money(total_absolute_residual),
                "maximum_absolute_residual": _money(maximum_absolute_residual),
                "status_counts": dict(reconciliation_statuses),
            },
            "profit_reconciliation": {
                "checked": profit_checked,
                "mismatch_count": profit_mismatches,
                "missing_bill_profit": missing_bill_profit,
                "missing_item_profit": missing_item_profit,
            },
            "other_checks": {
                "duplicate_bill_numbers": len(duplicate_keys),
                "bills_missing_bill_number": sum(
                    1
                    for bill in bills
                    if _is_blank(_value(bill, "Bill No"))
                ),
                "items_without_bill_number": len(orphan_blank_items),
                "items_referencing_unknown_bill": len(orphan_unknown_items),
                "bills_without_items": len(missing_item_bills),
                "item_total_mismatches": len(line_total_mismatches),
                "duplicate_customer_ids": duplicate_customer_ids,
                "customers_missing_id": sum(
                    1
                    for customer in customers
                    if _is_blank(_value(customer, "Customer ID"))
                ),
                "bills_missing_customer_id": missing_bill_customer_ids,
                "duplicate_profit_combinations": len(duplicate_profit_keys),
            },
            "headers": header_checks,
        },
    }


def get_sales_workspace() -> dict[str, Any]:
    """Return shared transaction data, calculations and integrity results."""
    from app.data.cache import get_data_cache

    return get_data_cache().get().sales


def audit_sales_data() -> dict[str, Any]:
    workspace = get_sales_workspace()

    summary = workspace["summary"]
    records = workspace["records"]
    issues = workspace["issues"]
    diagnostics = workspace["diagnostics"]

    bills = records["Bills"]
    items = records["BillItems"]
    profit_rows = records["Profit"]

    payment_modes = Counter()
    for bill in bills:
        payment_mode = normalise_payment_mode(
            _value(bill, "Payment Mode")
        )
        if payment_mode is not None:
            payment_modes[payment_mode] += 1

    dates = {
        str(_value(bill, "Date")).strip()
        for bill in bills
        if not _is_blank(_value(bill, "Date"))
    }

    return {
        "status": "completed",
        "read_only": True,
        "privacy": {
            "customer_names_returned": False,
            "customer_phone_numbers_returned": False,
            "customer_ids_returned": False,
            "raw_sheet_rows_returned": False,
        },
        "record_counts": summary["record_counts"],
        "headers": workspace["headers"],
        "bills": {
            "duplicate_bill_numbers": summary["other_checks"]["duplicate_bill_numbers"],
            "rows_missing_bill_number": summary["other_checks"]["bills_missing_bill_number"],
            "payment_mode_distribution": dict(payment_modes),
            "distinct_dates": len(dates),
            "date_samples": sorted(
                dates,
                key=lambda value: (
                    parse_indian_date(value) is not None,
                    parse_indian_date(value) or date.min,
                    value,
                ),
                reverse=True,
            )[:10],
            "numeric_errors": _number_audit(
                bills,
                [
                    "Courier Charges",
                    "GPay Charges",
                    "Final Total",
                    "Total Profit",
                ],
            ),
        },
        "bill_items": {
            "orphan_or_missing_bill_reference_rows": (
                summary["other_checks"]["items_without_bill_number"]
                + summary["other_checks"]["items_referencing_unknown_bill"]
            ),
            "orphan_rows": diagnostics["orphan_bill_items"],
            "line_total_mismatches": summary["other_checks"]["item_total_mismatches"],
            "numeric_errors": _number_audit(
                items,
                ["Qty", "Price", "Profit", "Total"],
            ),
        },
        "bill_reconciliation": {
            **summary["reconciliation"],
            "missing_item_bill_details": diagnostics["bills_without_items"],
        },
        "bill_profit_reconciliation": summary["profit_reconciliation"],
        "customers": {
            "duplicate_customer_ids": summary["other_checks"]["duplicate_customer_ids"],
            "rows_missing_customer_id": summary["other_checks"]["customers_missing_id"],
            "bills_missing_customer_id": summary["other_checks"]["bills_missing_customer_id"],
        },
        "profit_reference": {
            "duplicate_item_shade_combinations": summary["other_checks"]["duplicate_profit_combinations"],
            "numeric_errors": _number_audit(
                profit_rows,
                [
                    "Cost Price",
                    "Cash Selling Price",
                    "GPay Selling Price",
                    "Cash Packet Price",
                    "GPay Packet Price",
                    "Cash Profit",
                    "GPay Profit",
                    "Cash Packet Profit",
                    "GPay Packet Profit",
                ],
            ),
        },
        "issue_count": len(issues),
        "issues": issues,
        "notes": [
            "Blank Courier Charges and GPay Charges are treated as zero.",
            "Bills.Final Total is collected bill value.",
            "BillItems.Total is product line revenue.",
            "BillItems.Profit is recorded transaction profit.",
            "Line totals are audited against Qty multiplied by Price but are not overwritten.",
            "Orphan BillItems rows are excluded from bill-linked calculations.",
            "Bills without item rows are listed separately for investigation.",
            "Duplicate bill numbers are not arbitrarily reconciled.",
            "Historical profit is not recalculated using current Profit sheet prices.",
            "Customer names, phone numbers and IDs are not returned by this audit.",
            "Google Sheets access is read-only.",
        ],
    }


def get_sales_summary() -> dict[str, Any]:
    workspace = get_sales_workspace()
    return workspace["summary"]


def get_sales_issues(
    issue_type: str | None = None,
    severity: str | None = None,
    source_sheet: str | None = None,
) -> dict[str, Any]:
    workspace = get_sales_workspace()
    issues = workspace["issues"]

    if issue_type:
        issues = [
            issue for issue in issues
            if issue["type"] == issue_type
        ]

    if severity:
        issues = [
            issue for issue in issues
            if issue["severity"] == severity.lower()
        ]

    if source_sheet:
        issues = [
            issue for issue in issues
            if issue["source_sheet"].lower() == source_sheet.lower()
        ]

    return {
        "status": "completed",
        "count": len(issues),
        "issues": issues,
    }


def build_sales_transactions(
    workspace: dict[str, Any],
) -> list[dict[str, Any]]:
    bills = workspace["records"]["Bills"]
    items = workspace["records"]["BillItems"]

    bills_by_key: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for bill in bills:
        key = _normalise(_value(bill, "Bill No"))
        if key:
            bills_by_key[key].append(bill)

    duplicate_keys = {
        key
        for key, rows in bills_by_key.items()
        if len(rows) > 1
    }

    # Do not attach item rows to ambiguous duplicate bill numbers.
    items_by_key: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for item in items:
        key = _normalise(_value(item, "Bill No"))

        if key and key in bills_by_key and key not in duplicate_keys:
            items_by_key[key].append(item)

    transactions = []

    for bill in bills:
        bill_no = str(_value(bill, "Bill No") or "").strip()
        key = _normalise(bill_no)

        transaction_items = [
            {
                "sheet_row": item["_row"],
                "item": _value(item, "Item"),
                "shade": _value(item, "Shade / Variant"),
                "quantity": _value(item, "Qty"),
                "price": _value(item, "Price"),
                "profit": _value(item, "Profit"),
                "total": _value(item, "Total"),
            }
            for item in items_by_key.get(key, [])
        ]

        courier_raw = _value(bill, "Courier Charges")
        gpay_raw = _value(bill, "GPay Charges")

        courier = (
            ZERO if _is_blank(courier_raw) else _decimal(courier_raw)
        )
        gpay = (
            ZERO if _is_blank(gpay_raw) else _decimal(gpay_raw)
        )

        transactions.append({
            "sheet_row": bill["_row"],
            "bill_no": bill_no or None,
            "customer_id": _value(bill, "Customer ID") or None,
            "date": _value(bill, "Date"),
            "time": _value(bill, "Time"),
            "payment_mode": _value(bill, "Payment Mode"),
            "courier_charges": _money(courier),
            "gpay_charges": _money(gpay),
            "final_total": _money(
                _decimal(_value(bill, "Final Total"))
            ),
            "total_profit": _money(
                _decimal(_value(bill, "Total Profit"))
            ),
            "items": transaction_items,
            "item_count": len(transaction_items),
            "duplicate_bill_number": key in duplicate_keys,
        })

    transactions.sort(
        key=lambda row: (
            parse_indian_date(row["date"]) is not None,
            parse_indian_date(row["date"]) or date.min,
            str(row["date"]),
            str(row["time"]),
            row["sheet_row"],
        ),
        reverse=True,
    )

    return transactions


def build_customer_transactions(
    workspace: dict[str, Any],
    transactions: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    customer_rows_by_id: dict[str, int] = Counter(
        _normalise(_value(customer, "Customer ID"))
        for customer in workspace["records"]["Customers"]
        if _normalise(_value(customer, "Customer ID"))
    )
    return {
        key: [
            transaction
            for transaction in transactions
            if _normalise(transaction["customer_id"]) == key
        ]
        for key, count in customer_rows_by_id.items()
        if count == 1
    }


def _snapshot_transactions(snapshot: Any) -> list[dict[str, Any]]:
    transactions = snapshot.derived_sales.get("transactions")
    if transactions is None:
        return build_sales_transactions(snapshot.sales)
    return transactions


def get_sales_transactions(
    limit: int = 100,
    offset: int = 0,
    search: str | None = None,
    payment_mode: str | None = None,
) -> dict[str, Any]:
    from app.data.cache import get_data_cache

    snapshot = get_data_cache().get()
    transactions = _snapshot_transactions(snapshot)

    overall_total = len(transactions)
    payment_modes: set[str] = set()
    for transaction in transactions:
        mode = normalise_payment_mode(transaction["payment_mode"])
        if mode is not None:
            payment_modes.add(mode)
    available_payment_modes = sorted(payment_modes, key=str.casefold)
    query = search.strip().casefold() if search else ""
    selected_mode = normalise_payment_mode(payment_mode) if payment_mode else None
    matching = [
        transaction
        for transaction in transactions
        if (
            not query
            or any(
                query in str(transaction[field] or "").casefold()
                for field in ("bill_no", "date", "time", "payment_mode")
            )
        )
        and (
            selected_mode is None
            or (
                normalise_payment_mode(transaction["payment_mode"]) or ""
            ).casefold() == selected_mode.casefold()
        )
    ]

    return {
        "status": "completed",
        "total": len(matching),
        "overall_total": overall_total,
        "limit": limit,
        "offset": offset,
        "available_payment_modes": available_payment_modes,
        "transactions": matching[offset:offset + limit],
    }


def get_sales_transaction(
    bill_no: str,
) -> dict[str, Any] | None:
    from app.data.cache import get_data_cache

    snapshot = get_data_cache().get()
    workspace = snapshot.sales
    target = _normalise(bill_no)

    matches = [
        bill
        for bill in workspace["records"]["Bills"]
        if _normalise(_value(bill, "Bill No")) == target
    ]

    if not matches:
        return None

    transactions = _snapshot_transactions(snapshot)

    return {
        "status": "completed",
        "bill_no": bill_no,
        "duplicate_bill_number": len(matches) > 1,
        "records": [
            transaction
            for transaction in transactions
            if _normalise(transaction["bill_no"]) == target
        ],
    }
