import logging

from fastapi import APIRouter

from app.api._responses import run_route
from app.data.cache import DataRefreshError, get_data_cache

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/data", tags=["Data"])


@router.get("/cache")
def get_cache_status():
    return get_data_cache().status()


@router.post("/invalidate")
def invalidate_data():
    get_data_cache().invalidate()
    return {"status": "invalidated"}


@router.post("/refresh")
def refresh_data():
    snapshot = run_route(
        lambda: get_data_cache().get(force_refresh=True),
        logger=logger,
        log_message="Manual shared data refresh failed",
        status_code=503,
        detail=str,
        handled_exceptions=(DataRefreshError,),
    )

    return {
        "status": "success",
        "last_successful_refresh": snapshot.loaded_at.isoformat(),
        "request_count": snapshot.request_count,
        "request_counts": dict(snapshot.request_counts),
    }
