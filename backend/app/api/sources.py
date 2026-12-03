import logging
from fastapi import APIRouter, HTTPException
from app.data.cache import get_data_cache
from app.integrations.google_sheets import (
    get_workbook_headers,
    get_workbook_metadata,
)
from app.services.catalog import build_catalog
from app.services.catalog_audit import audit_catalog

router = APIRouter(prefix="/api/sources", tags=["Sources"])

# Routine source checks must never access Loft or Godown.
SOURCE_WORKBOOKS = ("hooks", "supplier")
def _source_error(exc: Exception) -> dict:
    """Return a useful but safe source connection error."""
    error_message = str(exc)

    if "not configured" in error_message:
        return {
            "status": "not_configured",
            "message": error_message,
        }

    if "valid JSON" in error_message:
        return {
            "status": "invalid_credentials",
            "message": error_message,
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
        registry = get_data_cache().get().registry
        return {
            "status": "success",
            "count": len(registry),
            "items": registry,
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
        return build_catalog()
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
        catalog = build_catalog()
        return audit_catalog(catalog)
    except Exception as exc:
        logging.exception("Catalogue audit failed")
        raise HTTPException(
            status_code=500,
            detail=(
                "Could not audit the catalogue. "
                "Check the backend terminal."
            ),
        ) from exc