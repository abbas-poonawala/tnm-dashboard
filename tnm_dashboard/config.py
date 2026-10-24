from __future__ import annotations

import os
from dataclasses import dataclass, field

from dotenv import load_dotenv

load_dotenv()


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    return default if value is None else value.strip().lower() in {"1", "true", "yes"}


def _csv(name: str, default: str) -> tuple[str, ...]:
    return tuple(item.strip().lower() for item in os.getenv(name, default).split(",") if item.strip())


@dataclass(frozen=True)
class Settings:
    demo_mode: bool = True
    auth_password_hash: str = ""
    session_ttl_minutes: int = 480
    service_account_json: str = ""
    stock_spreadsheet_id: str = ""
    hooks_spreadsheet_id: str = ""
    loft_spreadsheet_id: str = ""
    godown_spreadsheet_id: str = ""
    stock_tab: str = ""
    hooks_tab: str = ""
    loft_tab: str = ""
    godown_tab: str = ""
    control_writes_enabled: bool = False
    header_aliases: dict[str, tuple[str, ...]] = field(default_factory=dict)


def load_config() -> Settings:
    aliases = {
        "article": _csv("TNM_ARTICLE_HEADERS", "article,article name,product"),
        "category": _csv("TNM_CATEGORY_HEADERS", "category"),
        "subcategory": _csv("TNM_SUBCATEGORY_HEADERS", "subcategory"),
        "shade": _csv("TNM_SHADE_HEADERS", "shade,color,colour"),
        "variant": _csv("TNM_VARIANT_HEADERS", "variant"),
        "unit": _csv("TNM_UNIT_HEADERS", "unit,uom"),
        "pack_size": _csv("TNM_PACK_SIZE_HEADERS", "pack size,pack_size"),
        "quantity": _csv("TNM_QUANTITY_HEADERS", "quantity,qty,stock"),
    }
    return Settings(
        demo_mode=_bool("TNM_DEMO_MODE", True),
        auth_password_hash=os.getenv("TNM_AUTH_PASSWORD_HASH", ""),
        session_ttl_minutes=int(os.getenv("TNM_SESSION_TTL_MINUTES", "480")),
        service_account_json=os.getenv("TNM_SERVICE_ACCOUNT_JSON", ""),
        stock_spreadsheet_id=os.getenv("TNM_STOCK_RESTOCK_SPREADSHEET_ID", ""),
        hooks_spreadsheet_id=os.getenv("TNM_HOOKS_SPREADSHEET_ID", ""),
        loft_spreadsheet_id=os.getenv("TNM_LOFT_SPREADSHEET_ID", ""),
        godown_spreadsheet_id=os.getenv("TNM_GODOWN_SPREADSHEET_ID", ""),
        stock_tab=os.getenv("TNM_STOCK_TAB", ""),
        hooks_tab=os.getenv("TNM_HOOKS_TAB", ""),
        loft_tab=os.getenv("TNM_LOFT_TAB", ""),
        godown_tab=os.getenv("TNM_GODOWN_TAB", ""),
        control_writes_enabled=_bool("TNM_CONTROL_WRITES_ENABLED", False),
        header_aliases=aliases,
    )
