
import logging

from fastapi import APIRouter, HTTPException, Query

from app.api._responses import run_route
from app.services.sales import (
    audit_sales_data,
    get_sales_issues,
    get_sales_summary,
    get_sales_transaction,
    get_sales_transactions,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/sales", tags=["Sales"])


@router.get("/audit")
def get_sales_audit():
    return run_route(
        audit_sales_data,
        logger=logger,
        log_message="Sales data audit failed",
        status_code=500,
        detail="Sales data audit failed. Check the backend logs.",
    )


@router.get("/summary")
def get_sales_summary_endpoint():
    return run_route(
        get_sales_summary,
        logger=logger,
        log_message="Sales summary failed",
        status_code=500,
        detail="Could not calculate the sales summary.",
    )


@router.get("/issues")
def get_sales_issues_endpoint(
    issue_type: str | None = Query(default=None, max_length=100),
    severity: str | None = Query(default=None, max_length=50),
    source_sheet: str | None = Query(default=None, max_length=100),
):
    return run_route(
        lambda: get_sales_issues(
            issue_type=issue_type,
            severity=severity,
            source_sheet=source_sheet,
        ),
        logger=logger,
        log_message="Sales issue retrieval failed",
        status_code=500,
        detail="Could not retrieve sales data issues.",
    )


@router.get("/transactions")
def get_sales_transactions_endpoint(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    search: str | None = Query(default=None, max_length=200),
    payment_mode: str | None = Query(default=None, max_length=100),
):
    return run_route(
        lambda: get_sales_transactions(
            limit=limit,
            offset=offset,
            search=search,
            payment_mode=payment_mode,
        ),
        logger=logger,
        log_message="Sales transaction retrieval failed",
        status_code=500,
        detail="Could not retrieve sales transactions.",
    )


@router.get("/transactions/{bill_no}")
def get_sales_transaction_endpoint(bill_no: str):
    result = run_route(
        lambda: get_sales_transaction(bill_no),
        logger=logger,
        log_message="Sales transaction detail retrieval failed",
        status_code=500,
        detail="Could not retrieve this transaction.",
        rethrow_http_errors=True,
    )

    if result is None:
        raise HTTPException(
            status_code=404,
            detail="Bill not found.",
        )

    return result
