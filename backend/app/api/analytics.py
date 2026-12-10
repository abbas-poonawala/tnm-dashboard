import logging
from datetime import date
from typing import Any, Callable, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.api._responses import run_route
from app.services.colour_of_week import get_colour_of_week_analytics
from app.services.market_basket import get_incoming_stock, get_product_affinity
from app.services.trends import get_trends
from app.services.restocking import get_restock_analysis
from app.services.restock_log import read_restock_log, save_restock_log
from app.services.analytics import (
    get_category_analytics,
    get_overview_analytics,
    get_product_analytics,
    get_profitability_analytics,
    get_restocking_data,
)
from app.services.products import(
    category_share,
    category_share_over_time,
    dead_stock,
    inventory_metrics,
    margin_by_group,
    margin_vs_volume,
    pareto,
    product_rollup,
    stock_ageing,
    top_products,
    velocity,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


def _run_analytics(
    operation: Callable[[], Any],
    log_message: str,
    error_message: str,
    rethrow_http_errors: bool = False,
    **kwargs: Any,
) -> Any:
    return run_route(
        operation,
        logger=logger,
        log_message=log_message,
        status_code=503,
        detail=error_message,
        value_error_status=422,
        rethrow_http_errors=rethrow_http_errors,
        **kwargs,
    )


@router.get("/overview")
def overview(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: get_overview_analytics(start_date, end_date),
        "Overview analytics failed",
        "Could not load overview analytics.",
    )


@router.get("/colour-of-the-week")
def colour_of_the_week(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: get_colour_of_week_analytics(start_date, end_date),
        "Colour of the Week analytics failed",
        "Could not load Colour of the Week analytics.",
    )


@router.get("/categories")
def categories(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: get_category_analytics(start_date, end_date),
        "Category analytics failed",
        "Could not load category analytics.",
    )


@router.get("/products")
def products(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    category: str | None = Query(default=None, max_length=200),
    item: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    return _run_analytics(
        lambda: get_product_analytics(
            start_date=start_date,
            end_date=end_date,
            category=category,
            item=item,
            limit=limit,
            offset=offset,
        ),
        "Product analytics failed",
        "Could not load product analytics.",
    )


@router.get("/products/rollup")
def products_rollup(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    level: Literal["item", "shade"] = Query(default="item"),
):
    return _run_analytics(
        lambda: product_rollup(start_date, end_date, level),
        "Product rollup failed",
        "Could not load product rollup.",
    )


@router.get("/inventory/metrics")
def inventory_analytics_metrics(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: inventory_metrics(start_date, end_date),
        "Inventory metrics failed",
        "Could not load inventory metrics.",
    )


@router.get("/inventory/ageing")
def inventory_ageing():
    return _run_analytics(
        stock_ageing,
        "Inventory ageing failed",
        "Could not load inventory ageing.",
    )


@router.get("/profitability")
def profitability(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    category: str | None = Query(default=None, max_length=200),
    item: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    return _run_analytics(
        lambda: get_profitability_analytics(
            start_date=start_date,
            end_date=end_date,
            category=category,
            item=item,
            limit=limit,
            offset=offset,
        ),
        "Profitability analytics failed",
        "Could not load profitability analytics.",
    )


@router.get("/restocking")
def restocking(
    category: str | None = Query(default=None, max_length=200),
    search: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    return _run_analytics(
        lambda: get_restocking_data(
            category=category,
            search=search,
            limit=limit,
            offset=offset,
        ),
        "Restocking data retrieval failed",
        "Could not load restocking data.",
    )


class RestockLogItem(BaseModel):
    item: str = Field(min_length=1, max_length=300)
    shade: str = Field(default="", max_length=300)
    barcode: str = Field(default="", max_length=300)
    restock_from: str = Field(min_length=1, max_length=50)
    date: date
    notes: str = Field(default="", max_length=1000)
    current_quantity: float = Field(ge=0)
    restocked: bool = False


class RestockLogSaveRequest(BaseModel):
    items: list[RestockLogItem] = Field(min_length=1, max_length=500)


@router.get("/restocking/log")
def restocking_log():
    return _run_analytics(
        read_restock_log,
        "Restock Log read failed",
        "Could not read the Restock Log.",
        rethrow_http_errors=True,
    )


@router.post("/restocking/log")
def restocking_log_save(payload: RestockLogSaveRequest):
    return _run_analytics(
        lambda: save_restock_log([item.model_dump() for item in payload.items]),
        "Restock Log write failed",
        "Could not save the Restock Log.",
        rethrow_http_errors=True,
    )


@router.get("/restocking/analysis")
def restocking_analysis(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
    category: str | None = Query(default=None, max_length=200),
    threshold: int = Query(default=2, ge=1, le=1000),
    lead_time_days: int = Query(default=7, ge=0, le=365),
    cover_days: int = Query(default=14, ge=1, le=365),
    safety_days: int = Query(default=3, ge=0, le=365),
    dead_stock_days: int = Query(default=90, ge=1, le=3650),
):
    return _run_analytics(
        lambda: get_restock_analysis(
            start_date=start_date,
            end_date=end_date,
            search=search,
            category=category,
            threshold=threshold,
            lead_time_days=lead_time_days,
            cover_days=cover_days,
            safety_days=safety_days,
            dead_stock_days=dead_stock_days,
        ),
        "Restocking analysis failed",
        "Could not analyse restocking data.",
    )


@router.get("/product-affinity")
def product_affinity(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    combination_type: str = Query(default="popular_pairs", max_length=32),
    search: str | None = Query(default=None, max_length=200),
    min_bills: int = Query(default=3, ge=2, le=1000),
):
    return _run_analytics(
        lambda: get_product_affinity(
            start_date=start_date,
            end_date=end_date,
            combination_type=combination_type,
            search=search,
            min_bills=min_bills,
        ),
        "Product affinity analytics failed",
        "Could not load product affinity analytics.",
    )


@router.get("/incoming-stock")
def incoming_stock(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: get_incoming_stock(start_date, end_date),
        "Incoming stock analytics failed",
        "Could not load incoming stock.",
    )


@router.get("/trends")
def trends(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    grain: Literal["daily", "weekly", "monthly"] = Query(default="daily"),
):
    return _run_analytics(
        lambda: get_trends(start_date, end_date, grain),
        "Trends analytics failed",
        "Could not load trends analytics.",
    )

@router.get("/products/top")
def products_top(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    metric: Literal["revenue", "profit", "units"] = Query(default="revenue"),
    limit: int = Query(default=10, ge=1, le=50),
):
    return _run_analytics(
        lambda: top_products(start_date, end_date, metric, limit),
        "Top products failed",
        "Could not load top products.",
    )
@router.get("/products/margin")
def products_margin(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    level: Literal["category", "product"] = Query(default="product"),
):
    return _run_analytics(
        lambda: margin_by_group(start_date, end_date, level),
        "Margin analytics failed",
        "Could not load margin analytics.",
    )


@router.get("/products/margin-volume")
def products_margin_volume(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: margin_vs_volume(start_date, end_date),
        "Margin-volume analytics failed",
        "Could not load margin and volume analytics.",
    )


@router.get("/products/pareto")
def products_pareto(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: pareto(start_date, end_date),
        "Pareto analytics failed",
        "Could not load Pareto analytics.",
    )


@router.get("/products/velocity")
def products_velocity(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: velocity(start_date, end_date),
        "Velocity analytics failed",
        "Could not load sales velocity.",
    )


@router.get("/products/dead-stock")
def products_dead_stock(
    window_days: int = Query(default=90, ge=1),
):
    if window_days not in (60, 90):
        raise HTTPException(
            status_code=422,
            detail="window_days must be either 60 or 90.",
        )

    return _run_analytics(
        lambda: dead_stock(window_days),
        "Dead stock analytics failed",
        "Could not load dead stock.",
    )


@router.get("/categories/share")
def categories_share(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return _run_analytics(
        lambda: category_share(start_date, end_date),
        "Category share analytics failed",
        "Could not load category share.",
    )


@router.get("/categories/share-over-time")
def categories_share_over_time(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    grain: Literal["daily", "weekly", "monthly"] = Query(default="monthly"),
):
    return _run_analytics(
        lambda: category_share_over_time(start_date, end_date, grain),
        "Category share over time failed",
        "Could not load category share over time.",
    )