
import logging

from fastapi import APIRouter, HTTPException, Query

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
    try:
        return audit_sales_data()
    except Exception:
        logger.exception("Sales data audit failed")
        raise HTTPException(
            status_code=500,
            detail="Sales data audit failed. Check the backend logs.",
        )


@router.get("/summary")
def get_sales_summary_endpoint():
    try:
        return get_sales_summary()
    except Exception:
        logger.exception("Sales summary failed")
        raise HTTPException(
            status_code=500,
            detail="Could not calculate the sales summary.",
        )


@router.get("/issues")
def get_sales_issues_endpoint(
    issue_type: str | None = Query(default=None, max_length=100),
    severity: str | None = Query(default=None, max_length=50),
    source_sheet: str | None = Query(default=None, max_length=100),
):
    try:
        return get_sales_issues(
            issue_type=issue_type,
            severity=severity,
            source_sheet=source_sheet,
        )
    except Exception:
        logger.exception("Sales issue retrieval failed")
        raise HTTPException(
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
    try:
        return get_sales_transactions(
            limit=limit,
            offset=offset,
            search=search,
            payment_mode=payment_mode,
        )
    except Exception:
        logger.exception("Sales transaction retrieval failed")
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve sales transactions.",
        )


@router.get("/transactions/{bill_no}")
def get_sales_transaction_endpoint(bill_no: str):
    try:
        result = get_sales_transaction(bill_no)

        if result is None:
            raise HTTPException(
                status_code=404,
                detail="Bill not found.",
            )

        return result
    except HTTPException:
        raise
    except Exception:
        logger.exception("Sales transaction detail retrieval failed")
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve this transaction.",
        )
