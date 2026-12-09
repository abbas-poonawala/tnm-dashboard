import logging
from datetime import date
from typing import Any, Callable

from fastapi import APIRouter, HTTPException, Query

from app.api._responses import run_route
from app.services.customer_metrics import (
    get_customer_cohorts,
    get_customer_concentration,
    get_customer_segments,
    get_lapsed_customers,
)
from app.services.customers import get_customer, get_customers

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/customers", tags=["Customers"])


def _run_customer_analytics(
    operation: Callable[[], Any],
    log_message: str,
    detail: str,
) -> Any:
    return run_route(
        operation,
        logger=logger,
        log_message=log_message,
        status_code=503,
        detail=detail,
        value_error_status=422,
    )


@router.get("")
def get_customers_endpoint(
    search: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    return run_route(
        lambda: get_customers(search=search, limit=limit, offset=offset),
        logger=logger,
        log_message="Customer data retrieval failed",
        status_code=503,
        detail="Could not load customer data.",
    )


@router.get("/analytics/segments")
def customer_segments_endpoint(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_customer_analytics(
        lambda: get_customer_segments(start_date, end_date),
        "Customer segment analytics failed",
        "Could not load customer segments.",
    )


@router.get("/analytics/cohorts")
def customer_cohorts_endpoint(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_customer_analytics(
        lambda: get_customer_cohorts(start_date, end_date),
        "Customer cohort analytics failed",
        "Could not load customer cohorts.",
    )


@router.get("/analytics/lapsed")
def lapsed_customers_endpoint(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    days: int = Query(default=90, ge=1, le=3650),
):
    return _run_customer_analytics(
        lambda: get_lapsed_customers(start_date, end_date, days),
        "Lapsed customer analytics failed",
        "Could not load lapsed customers.",
    )


@router.get("/analytics/concentration")
def customer_concentration_endpoint(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_customer_analytics(
        lambda: get_customer_concentration(start_date, end_date),
        "Customer concentration analytics failed",
        "Could not load customer concentration.",
    )


@router.get("/{customer_id}")
def get_customer_endpoint(customer_id: str):
    result = run_route(
        lambda: get_customer(customer_id),
        logger=logger,
        log_message="Customer profile retrieval failed",
        status_code=503,
        detail="Could not load this customer profile.",
        value_error_status=409,
    )

    if result is None:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return result
