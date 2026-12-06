import logging
from time import monotonic

from fastapi import APIRouter, HTTPException

from app.data.cache import get_data_cache
from app.integrations.google_sheets import (
    get_workbook_headers,
    get_workbook_metadata,
)

router = APIRouter(prefix="/api/sources", tags=["Sources"])

SOURCE_WORKBOOKS = ("hooks", "supplier")

_PROBE_TTL_SECONDS = 60
_probe_cache: dict[str, tuple[float, dict]] = {}


def _cached_probe(name: str, build) -> dict:
    """Cache source probes briefly so they cannot be used to burn quota."""
    now = monotonic()
    entry = _probe_cache.get(name)

    if entry and now - entry[0] < _PROBE_TTL_SECONDS:
        return entry[1]

    result = build()
    _probe_cache[name] = (now, result)
    return result


def _source_error(exc: Exception) -> dict:
    """Return a useful but safe source connection error."""
    error_message = str(exc)

    if "not configured" in error_message:
        return {
            "status": "not_configured",
            "message": "This workbook is not configured on the server.",
        }

    if "valid JSON" in error_message:
        return {
            "status": "invalid_credentials",
            "message": "The Google credentials on the server are invalid.",
        }

    return {
        "status": "connection_error",
        "message": (
            "Could not access this workbook. "
            "Check credentials and sharing permissions."
        ),
    }


@router.get("/check")
def check_sources():
    return _cached_probe("check", _check_sources)


def _check_sources():
    results = {}

    for workbook in SOURCE_WORKBOOKS:
        try:
            metadata = get_workbook_metadata(workbook)
            results[workbook] = {
                "status": "connected",
                "title": metadata["title"],
                "sheet_count": len(metadata["sheets"]),
                "sheets": metadata["sheets"],
            }
        except Exception as exc:
            results[workbook] = _source_error(exc)

    connected = sum(
        item["status"] == "connected"
        for item in results.values()
    )

    return {
        "connected": connected,
        "total": len(SOURCE_WORKBOOKS),
        "status": (
            "healthy"
            if connected == len(SOURCE_WORKBOOKS)
            else "partial"
        ),
        "sources": results,
    }


@router.get("/scan")
def scan_sources():
    return _cached_probe("scan", _scan_sources)


def _scan_sources():
    results = {}

    for workbook in SOURCE_WORKBOOKS:
        try:
            results[workbook] = {
                "status": "scanned",
                **get_workbook_headers(workbook),
            }
        except Exception:
            logging.exception(
                "Header scan failed for workbook: %s",
                workbook,
            )
            results[workbook] = {
                "status": "error",
                "message": "Could not scan workbook headers.",
            }

    return {
        "status": "complete",
        "workbooks": results,
    }


@router.get("/registry")
def read_registry():
    try:
        snapshot = get_data_cache().get()

        return {
            "status": "success",
            "count": len(snapshot.registry),
            "items": snapshot.registry,
        }

    except Exception as exc:
        logging.exception("Hooks Registry read failed")
        raise HTTPException(
            status_code=500,
            detail="Could not read the Hooks Registry.",
        ) from exc


@router.get("/products")
def get_products():
    try:
        snapshot = get_data_cache().get()

        if not snapshot.valued_catalog:
            raise RuntimeError(
                "The shared snapshot does not contain a valued catalogue."
            )

        return snapshot.valued_catalog

    except Exception as exc:
        logging.exception("Product catalogue read failed")
        raise HTTPException(
            status_code=500,
            detail=(
                "Could not build the product catalogue. "
                "Check the backend terminal."
            ),
        ) from exc


@router.get("/audit")
def get_catalog_audit():
    try:
        snapshot = get_data_cache().get()

        if not snapshot.catalog_audit:
            raise RuntimeError(
                "The shared snapshot does not contain a catalogue audit."
            )

        return snapshot.catalog_audit

    except Exception as exc:
        logging.exception("Catalogue audit failed")
        raise HTTPException(
            status_code=500,
            detail=(
                "Could not audit the catalogue. "
                "Check the backend terminal."
            ),
        ) from exc