import logging

from fastapi import APIRouter, HTTPException, Query

from app.services.customers import get_customer, get_customers

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/customers", tags=["Customers"])


@router.get("")
def get_customers_endpoint(
    search: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    try:
        return get_customers(search=search, limit=limit, offset=offset)
    except Exception as exc:
        logger.exception("Customer data retrieval failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load customer data.",
        ) from exc


@router.get("/{customer_id}")
def get_customer_endpoint(customer_id: str):
    try:
        result = get_customer(customer_id)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Customer profile retrieval failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load this customer profile.",
        ) from exc

    if result is None:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return result
