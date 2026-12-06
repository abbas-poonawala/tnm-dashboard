import logging
from datetime import date

from fastapi import APIRouter, HTTPException, Query

from app.services.market_basket import get_incoming_stock, get_product_affinity
from app.services.analytics import (
    get_category_analytics,
    get_overview_analytics,
    get_product_analytics,
    get_profitability_analytics,
    get_restocking_data,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


def _invalid_date_range(exc: ValueError) -> HTTPException:
    return HTTPException(status_code=422, detail=str(exc))


@router.get("/overview")
def overview(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    try:
        return get_overview_analytics(start_date, end_date)
    except ValueError as exc:
        raise _invalid_date_range(exc) from exc
    except Exception as exc:
        logger.exception("Overview analytics failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load overview analytics.",
        ) from exc


@router.get("/categories")
def categories(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    try:
        return get_category_analytics(start_date, end_date)
    except ValueError as exc:
        raise _invalid_date_range(exc) from exc
    except Exception as exc:
        logger.exception("Category analytics failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load category analytics.",
        ) from exc


@router.get("/products")
def products(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    category: str | None = Query(default=None, max_length=200),
    item: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    try:
        return get_product_analytics(
            start_date=start_date,
            end_date=end_date,
            category=category,
            item=item,
            limit=limit,
            offset=offset,
        )
    except ValueError as exc:
        raise _invalid_date_range(exc) from exc
    except Exception as exc:
        logger.exception("Product analytics failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load product analytics.",
        ) from exc


@router.get("/profitability")
def profitability(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    category: str | None = Query(default=None, max_length=200),
    item: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    try:
        return get_profitability_analytics(
            start_date=start_date,
            end_date=end_date,
            category=category,
            item=item,
            limit=limit,
            offset=offset,
        )
    except ValueError as exc:
        raise _invalid_date_range(exc) from exc
    except Exception as exc:
        logger.exception("Profitability analytics failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load profitability analytics.",
        ) from exc


@router.get("/restocking")
def restocking(
    category: str | None = Query(default=None, max_length=200),
    search: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    try:
        return get_restocking_data(
            category=category,
            search=search,
            limit=limit,
            offset=offset,
        )
    except Exception as exc:
        logger.exception("Restocking data retrieval failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load restocking data.",
        ) from exc


@router.get("/product-affinity")
def product_affinity(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    mode: str = Query(default="product_shade"),
    min_support: float = Query(default=0.01, ge=0, le=1),
    min_confidence: float = Query(default=0.1, ge=0, le=1),
    min_lift: float = Query(default=1.0, ge=0),
    max_items: int = Query(default=4, ge=2, le=5),
    min_bills: int = Query(default=3, ge=2, le=1000),
):
    try:
        return get_product_affinity(
            start_date, end_date, mode, min_support, min_confidence, min_lift, max_items, min_bills
        )
    except ValueError as exc:
        raise _invalid_date_range(exc) from exc
    except Exception as exc:
        logger.exception("Product affinity analytics failed")
        raise HTTPException(status_code=503, detail="Could not load product affinity analytics.") from exc


@router.get("/incoming-stock")
def incoming_stock(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    try:
        return get_incoming_stock(start_date, end_date)
    except ValueError as exc:
        raise _invalid_date_range(exc) from exc
    except Exception as exc:
        logger.exception("Incoming stock analytics failed")
        raise HTTPException(status_code=503, detail="Could not load incoming stock.") from exc
