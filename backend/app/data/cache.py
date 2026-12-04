import logging
import os
from pathlib import Path
from threading import Condition
from time import monotonic
from typing import Callable

from dotenv import load_dotenv

from app.data.schemas import DataSnapshot

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(PROJECT_ROOT / ".env.local", override=True)


class DataRefreshError(RuntimeError):
    """Raised when a complete shared dataset cannot be loaded."""


class DatasetCache:
    def __init__(
        self,
        loader: Callable[[], DataSnapshot],
        ttl_seconds: float = 300,
        failure_backoff_seconds: float = 30,
    ) -> None:
        if ttl_seconds <= 0:
            raise ValueError("Cache TTL must be greater than zero.")

        self._loader = loader
        self._ttl_seconds = ttl_seconds
        self._failure_backoff_seconds = failure_backoff_seconds
        self._retry_after = 0.0
        self._condition = Condition()
        self._snapshot: DataSnapshot | None = None
        self._expires_at = 0.0
        self._refreshing = False
        self._last_attempt_succeeded = False
        self._last_error: str | None = None

    def get(self, force_refresh: bool = False) -> DataSnapshot:
        with self._condition:
            if (
                not force_refresh
                and self._snapshot is not None
                and monotonic() < self._expires_at
            ):
                return self._snapshot

            # After a failed refresh, keep serving the previous snapshot
            # instead of retrying the source on every request.
            if (
                not force_refresh
                and self._snapshot is not None
                and monotonic() < self._retry_after
            ):
                return self._snapshot

            if self._refreshing:
                self._condition.wait_for(lambda: not self._refreshing)

                if self._last_attempt_succeeded and self._snapshot is not None:
                    return self._snapshot
                if not force_refresh and self._snapshot is not None:
                    return self._snapshot

                raise DataRefreshError(
                    "The shared data refresh failed; the previous cache was retained."
                )

            self._refreshing = True

        try:
            candidate = self._loader()
        except Exception as exc:
            logger.exception("Shared data refresh failed")
            with self._condition:
                self._last_attempt_succeeded = False
                self._retry_after = monotonic() + self._failure_backoff_seconds
                self._last_error = (
                    "Data refresh failed; the previous cache was retained."
                )
                self._refreshing = False
                self._condition.notify_all()

            if not force_refresh and self._snapshot is not None:
                return self._snapshot

            raise DataRefreshError(
                "The shared data refresh failed; the previous cache was retained."
            ) from exc

        with self._condition:
            self._snapshot = candidate
            self._expires_at = monotonic() + self._ttl_seconds
            self._last_attempt_succeeded = True
            self._retry_after = 0.0
            self._last_error = None
            self._refreshing = False
            self._condition.notify_all()
            return candidate

    def invalidate(self) -> None:
        with self._condition:
            self._expires_at = 0.0
            self._retry_after = 0.0

    def status(self) -> dict[str, object]:
        with self._condition:
            snapshot = self._snapshot
            return {
                "loaded": snapshot is not None,
                "stale": (
                    snapshot is not None
                    and monotonic() >= self._expires_at
                ),
                "refresh_in_progress": self._refreshing,
                "ttl_seconds": self._ttl_seconds,
                "last_successful_refresh": (
                    snapshot.loaded_at.isoformat()
                    if snapshot is not None
                    else None
                ),
                "request_count": (
                    snapshot.request_count
                    if snapshot is not None
                    else 0
                ),
                "request_counts": (
                    dict(snapshot.request_counts)
                    if snapshot is not None
                    else {}
                ),
                "last_error": self._last_error,
            }


def _cache_ttl() -> float:
    value = os.getenv("TNM_DATA_CACHE_TTL_SECONDS", "300")
    try:
        ttl = float(value)
    except ValueError as exc:
        raise ValueError(
            "TNM_DATA_CACHE_TTL_SECONDS must be a positive number."
        ) from exc

    if ttl <= 0:
        raise ValueError(
            "TNM_DATA_CACHE_TTL_SECONDS must be a positive number."
        )
    return ttl


def _load_dataset() -> DataSnapshot:
    from app.data.loader import load_dataset

    return load_dataset()


_data_cache = DatasetCache(_load_dataset, ttl_seconds=_cache_ttl())


def get_data_cache() -> DatasetCache:
    return _data_cache

