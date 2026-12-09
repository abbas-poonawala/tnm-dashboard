import logging

from fastapi import APIRouter, Header, HTTPException, Query

from app.api._responses import run_route
from app.security import cron_authorized
from app.services.daily_summary import SummaryDeliveryError, build_daily_summary

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/cron", tags=["Cron"])


@router.get("/daily-summary")
def daily_summary(
    authorization: str | None = Header(default=None),
    dry_run: bool = Query(default=False),
):
    if not cron_authorized(authorization or ""):
        raise HTTPException(status_code=401, detail="Invalid cron credentials.")

    def run() -> dict:
        try:
            return build_daily_summary(send=not dry_run)
        except SummaryDeliveryError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    return run_route(
        run,
        logger=logger,
        log_message="Daily summary failed",
        status_code=503,
        detail="Could not build the daily summary.",
        value_error_status=422,
        rethrow_http_errors=True,
    )
