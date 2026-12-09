import logging
from datetime import date
from typing import Literal

from fastapi import APIRouter, Query, Response

from app.api._responses import run_route
from app.services.exports import ExportResource, csv_response, export_rows

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/exports", tags=["Exports"])


@router.get("/{resource}.csv")
def export_csv(
    resource: ExportResource,
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
    category: str | None = Query(default=None, max_length=200),
    item: str | None = Query(default=None, max_length=200),
    payment_mode: str | None = Query(default=None, max_length=100),
    level: Literal["item", "shade"] = Query(default="shade"),
):
    result = run_route(
        lambda: csv_response(
            f"{resource}.csv",
            export_rows(
                resource, start_date=start_date, end_date=end_date,
                search=search, category=category, item=item,
                payment_mode=payment_mode, level=level,
            ),
        ),
        logger=logger,
        log_message="CSV export failed",
        status_code=503,
        detail="Could not generate the CSV export.",
        value_error_status=422,
    )
    filename, body = result
    return Response(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
