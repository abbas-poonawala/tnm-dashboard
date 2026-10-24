from __future__ import annotations

import json
from collections.abc import Iterable

from .config import Settings
from .models import InventoryResult, InventoryRow
from .normalization import row_from_sheet


class InventoryRepository:
    def __init__(self, config: Settings) -> None:
        self.config = config

    def read_inventory(self, demo_rows: list[InventoryRow] | None) -> InventoryResult:
        if demo_rows is not None:
            return InventoryResult(demo_rows, sorted({row.source for row in demo_rows}), [])
        if not self.config.service_account_json:
            return InventoryResult([], [], ["Service-account configuration is missing."])
        try:
            import gspread
            from google.oauth2.service_account import Credentials

            credentials = Credentials.from_service_account_info(
                json.loads(self.config.service_account_json),
                scopes=["https://www.googleapis.com/auth/spreadsheets.readonly"],
            )
            client = gspread.authorize(credentials)
            sources = [
                ("Store", self.config.stock_spreadsheet_id, self.config.stock_tab),
                ("Loft", self.config.loft_spreadsheet_id, self.config.loft_tab),
                ("Godown", self.config.godown_spreadsheet_id, self.config.godown_tab),
            ]
            rows: list[InventoryRow] = []
            errors: list[str] = []
            successful: list[str] = []
            for source, spreadsheet_id, tab in sources:
                try:
                    records = client.open_by_key(spreadsheet_id).worksheet(tab).get_all_records()
                    parsed = [row_from_sheet(record, source, self.config.header_aliases) for record in records]
                    rows.extend(parsed)
                    successful.append(source)
                except (KeyError, ValueError, gspread.exceptions.GSpreadException) as exc:
                    errors.append(f"{source}: {exc}")
            return InventoryResult(rows, successful, errors)
        except (ValueError, json.JSONDecodeError, ImportError) as exc:
            return InventoryResult([], [], [f"Inventory connection failed: {exc}"])

    @staticmethod
    def search(rows: Iterable[InventoryRow], query: str) -> list[InventoryRow]:
        needle = query.casefold().strip()
        if not needle:
            return list(rows)
        fields = ("source", "category", "subcategory", "article", "shade", "variant", "unit", "pack_size")
        return [row for row in rows if any(needle in str(getattr(row, field)).casefold() for field in fields)]
