import logging

from fastapi import APIRouter

from app.api._responses import run_route
from app.services.suppliers import get_supplier_data

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/suppliers", tags=["Suppliers"])


@router.get("")
def get_suppliers():
    return run_route(
        get_supplier_data,
        logger=logger,
        log_message="Supplier data retrieval failed",
        status_code=503,
        detail="Could not load supplier data.",
    )
