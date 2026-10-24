from __future__ import annotations

import math
import re
from collections.abc import Mapping

from .models import InventoryRow


def normalize(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip().casefold())


def resolve_header(headers: list[str], aliases: tuple[str, ...]) -> str | None:
    normalized = {normalize(header): header for header in headers}
    for alias in aliases:
        if normalize(alias) in normalized:
            return normalized[normalize(alias)]
    return None


def row_from_sheet(
    raw: Mapping[str, object], source: str, aliases: dict[str, tuple[str, ...]]
) -> InventoryRow:
    headers = list(raw)
    values: dict[str, str] = {}
    for field, field_aliases in aliases.items():
        header = resolve_header(headers, field_aliases)
        if field in {"article", "quantity"} and header is None:
            raise ValueError(f"{source}: required header for {field!r} is missing")
        values[field] = str(raw.get(header, "")).strip() if header else ""
    try:
        quantity = float(values["quantity"] or 0)
    except ValueError as exc:
        raise ValueError(f"{source}: invalid quantity {values['quantity']!r}") from exc
    if not math.isfinite(quantity):
        raise ValueError(f"{source}: quantity must be finite")
    return InventoryRow(source=source, quantity=quantity, **{key: values[key] for key in values if key != "quantity"})
