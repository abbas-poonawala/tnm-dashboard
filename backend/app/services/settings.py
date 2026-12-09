"""Validated, server-owned operations settings.

The JSON file is the small persistent store for self-hosted deployments. On
Vercel, function storage is read-only, so TNM_SETTINGS_JSON is the persistent
store and the bundled file supplies defaults. We never pretend a /tmp write is
durable: the API reports when settings must be changed in the environment.
"""
import json
import os
import re
import tempfile
from copy import deepcopy
from pathlib import Path
from threading import Lock
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

DEFAULT_SETTINGS_PATH = Path(__file__).with_name("settings.json")
DEFAULT_SETTINGS = {
    "revenue_target": 1_000_000,
    "profit_target": 300_000,
    "margin_target_percent": 40,
    "stock_cover_days": 14,
    "alert_window_days": 30,
    "daily_summary_recipients": [],
}
_WRITE_LOCK = Lock()
_EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class OperationsSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    revenue_target: float = Field(default=1_000_000, ge=0, le=1_000_000_000_000)
    profit_target: float = Field(default=300_000, ge=0, le=1_000_000_000_000)
    margin_target_percent: float = Field(default=40, ge=-100, le=100)
    stock_cover_days: int = Field(default=14, ge=1, le=365)
    alert_window_days: int = Field(default=30, ge=1, le=365)
    daily_summary_recipients: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("daily_summary_recipients")
    @classmethod
    def valid_recipients(cls, values: list[str]) -> list[str]:
        cleaned = []
        for value in values:
            address = value.strip()
            if not _EMAIL.fullmatch(address) or "\r" in address or "\n" in address:
                raise ValueError("Daily summary recipients must be valid email addresses.")
            if address.casefold() not in {item.casefold() for item in cleaned}:
                cleaned.append(address)
        return cleaned


class SettingsWriteError(RuntimeError):
    pass


def _settings_path() -> Path:
    configured = os.getenv("TNM_SETTINGS_FILE")
    return Path(configured).expanduser() if configured else DEFAULT_SETTINGS_PATH


def _environment_overrides() -> dict[str, Any]:
    raw = os.getenv("TNM_SETTINGS_JSON", "").strip()
    if not raw:
        return {}
    try:
        value = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ValueError("TNM_SETTINGS_JSON must contain valid JSON.") from exc
    if not isinstance(value, dict):
        raise ValueError("TNM_SETTINGS_JSON must be a JSON object.")
    return value


def get_settings() -> tuple[OperationsSettings, dict[str, Any]]:
    path = _settings_path()
    file_values: dict[str, Any] = {}
    if path.exists():
        try:
            value = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError(f"Could not read operations settings from {path}.") from exc
        if not isinstance(value, dict):
            raise ValueError("Operations settings must be a JSON object.")
        file_values = value

    overrides = _environment_overrides()
    environment_managed = bool(os.getenv("TNM_SETTINGS_JSON", "").strip())
    validated = OperationsSettings.model_validate({**file_values, **overrides})
    if environment_managed or os.getenv("VERCEL"):
        storage = {
            "editable": False,
            "source": "environment" if environment_managed else "bundled-default",
            "path": None,
        }
    else:
        storage = {"editable": True, "source": "file", "path": str(path)}
    return validated, storage


def save_settings(settings: OperationsSettings) -> dict[str, Any]:
    _, storage = get_settings()
    if not storage["editable"]:
        raise SettingsWriteError(
            "Settings are managed by TNM_SETTINGS_JSON in this deployment. "
            "Update that environment variable and redeploy."
        )
    path = _settings_path()
    payload = deepcopy(settings.model_dump())
    try:
        with _WRITE_LOCK:
            path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(
                "w", encoding="utf-8", dir=path.parent, delete=False,
            ) as handle:
                temporary = Path(handle.name)
                json.dump(payload, handle, indent=2, ensure_ascii=False)
                handle.write("\n")
            temporary.replace(path)
    except OSError as exc:
        raise SettingsWriteError("Could not persist operations settings.") from exc
    return {
        "status": "saved",
        "settings": settings.model_dump(),
        "storage": storage,
    }


def public_settings(settings: OperationsSettings, storage: dict[str, Any]) -> dict[str, Any]:
    return {
        "status": "completed",
        "settings": settings.model_dump(),
        "storage": storage,
    }
