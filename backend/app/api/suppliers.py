import logging

from fastapi import APIRouter, HTTPException

from app.services.suppliers import get_supplier_data

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/suppliers", tags=["Suppliers"])


@router.get("")
def get_suppliers():
    try:
        return get_supplier_data()
    except Exception as exc:
        logger.exception("Supplier data retrieval failed")
        raise HTTPException(
            status_code=503,
            detail="Could not load supplier data.",
        ) from exc
