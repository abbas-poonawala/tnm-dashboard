import logging
from typing import Callable, TypeVar

from fastapi import HTTPException

T = TypeVar("T")


def run_route(
    operation: Callable[[], T],
    *,
    logger: logging.Logger,
    log_message: str,
    status_code: int,
    detail: str | Callable[[Exception], str],
    value_error_status: int | None = None,
    rethrow_http_errors: bool = False,
    handled_exceptions: tuple[type[Exception], ...] = (Exception,),
) -> T:
    """Run a route operation while preserving its public error contract."""
    try:
        return operation()
    except handled_exceptions as exc:
        if isinstance(exc, HTTPException) and rethrow_http_errors:
            raise
        if isinstance(exc, ValueError) and value_error_status is not None:
            raise HTTPException(
                status_code=value_error_status,
                detail=str(exc),
            ) from exc

        logger.exception(log_message)
        error_detail = detail(exc) if callable(detail) else detail
        raise HTTPException(
            status_code=status_code,
            detail=error_detail,
        ) from exc
