import logging

from fastapi import APIRouter, HTTPException, Query

from app.api._responses import run_route
from app.services.customers import get_customer, get_customers

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/customers", tags=["Customers"])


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
