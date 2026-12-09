import logging
from datetime import date
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.api._responses import run_route
from app.services.operations import build_operations_status
from app.services.settings import (
    OperationsSettings,
    SettingsWriteError,
    get_settings,
    public_settings,
    save_settings,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/operations", tags=["Operations"])


@router.get("/status")
def operations_status(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
):
    return run_route(
        lambda: build_operations_status(start_date, end_date),
        logger=logger,
        log_message="Operations status failed",
        status_code=503,
        detail="Could not load operations targets and alerts.",
        value_error_status=422,
    )


@router.get("/settings")
def read_settings():
    return run_route(
        lambda: public_settings(*get_settings()),
        logger=logger,
        log_message="Settings retrieval failed",
        status_code=503,
        detail="Could not load operations settings.",
        value_error_status=422,
    )


@router.put("/settings")
def update_settings(settings: OperationsSettings) -> dict[str, Any]:
    try:
        return save_settings(settings)
    except SettingsWriteError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
