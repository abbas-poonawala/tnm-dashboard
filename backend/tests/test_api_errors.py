import logging

import pytest
from fastapi import HTTPException

from app.api._responses import run_route


logger = logging.getLogger(__name__)


def _raise(error: Exception):
    raise error


def test_run_route_maps_value_errors_without_logging_them_as_server_errors():
    with pytest.raises(HTTPException) as caught:
        run_route(
            lambda: _raise(ValueError("start_date must be on or before end_date.")),
            logger=logger,
            log_message="Analytics failed",
            status_code=503,
            detail="Could not load analytics.",
            value_error_status=422,
        )

    assert caught.value.status_code == 422
    assert caught.value.detail == "start_date must be on or before end_date."


def test_run_route_preserves_public_detail_and_exception_cause():
    error = RuntimeError("private backend detail")

    with pytest.raises(HTTPException) as caught:
        run_route(
            lambda: _raise(error),
            logger=logger,
            log_message="Sales failed",
            status_code=500,
            detail="Could not retrieve sales.",
        )

    assert caught.value.status_code == 500
    assert caught.value.detail == "Could not retrieve sales."
    assert caught.value.__cause__ is error


def test_run_route_can_preserve_an_existing_http_error():
    error = HTTPException(status_code=404, detail="Bill not found.")

    with pytest.raises(HTTPException) as caught:
        run_route(
            lambda: _raise(error),
            logger=logger,
            log_message="Transaction failed",
            status_code=500,
            detail="Could not retrieve this transaction.",
            rethrow_http_errors=True,
        )

    assert caught.value is error


def test_run_route_only_handles_the_requested_exception_types():
    error = RuntimeError("unexpected")

    with pytest.raises(RuntimeError) as caught:
        run_route(
            lambda: _raise(error),
            logger=logger,
            log_message="Refresh failed",
            status_code=503,
            detail=str,
            handled_exceptions=(ValueError,),
        )

    assert caught.value is error
