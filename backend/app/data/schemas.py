from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


@dataclass(frozen=True)
class DataSnapshot:
    """A complete, immutable-by-convention view of loaded workbook data."""

    catalog: dict[str, Any]
    sales: dict[str, Any]
    suppliers: dict[str, Any]
    registry: list[dict[str, Any]]
    loaded_at: datetime
    request_count: int
    request_counts: dict[str, int]
    incoming_log: list[dict[str, Any]] = field(default_factory=list)

    # Calculated once during the central dataset refresh.
    valued_catalog: dict[str, Any] = field(default_factory=dict)
    catalog_audit: dict[str, Any] = field(default_factory=dict)
    derived_sales: dict[str, Any] = field(default_factory=dict)