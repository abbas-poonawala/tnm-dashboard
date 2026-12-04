from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Event
import unittest

from app.data.cache import DataRefreshError, DatasetCache
from app.data.parser import normalise_payment_mode, parse_indian_date
from app.data.schemas import DataSnapshot


def snapshot(request_count: int = 0) -> DataSnapshot:
    return DataSnapshot(
        catalog={},
        sales={},
        suppliers={},
        registry=[],
        loaded_at=datetime.now(timezone.utc),
        request_count=request_count,
        request_counts={},
    )


class SharedParserTests(unittest.TestCase):
    def test_indian_dates_sort_chronologically(self) -> None:
        values = ["1/10/2026", "29/7/2026"]
        ordered = sorted(
            values,
            key=parse_indian_date,
            reverse=True,
        )

        self.assertEqual(ordered, ["1/10/2026", "29/7/2026"])

    def test_payment_modes_normalise_without_guessing_unknowns(self) -> None:
        self.assertEqual(normalise_payment_mode("Cash"), "Cash")
        self.assertEqual(normalise_payment_mode("cash"), "Cash")
        self.assertEqual(normalise_payment_mode("CASH"), "Cash")
        self.assertEqual(normalise_payment_mode("GPay"), "GPay")
        self.assertEqual(normalise_payment_mode("gpay"), "GPay")
        self.assertEqual(normalise_payment_mode("GPAY"), "GPay")
        self.assertEqual(normalise_payment_mode("Bank transfer"), "Bank transfer")
        self.assertIsNone(normalise_payment_mode("  "))


class DatasetCacheTests(unittest.TestCase):
    def test_cache_reuses_one_snapshot_until_refresh(self) -> None:
        calls = 0

        def loader() -> DataSnapshot:
            nonlocal calls
            calls += 1
            return snapshot(calls)

        cache = DatasetCache(loader, ttl_seconds=60)
        first = cache.get()
        second = cache.get()

        self.assertIs(first, second)
        self.assertEqual(calls, 1)

        third = cache.get(force_refresh=True)
        self.assertEqual(calls, 2)
        self.assertIsNot(first, third)

    def test_invalidation_causes_next_read_to_refresh(self) -> None:
        calls = 0

        def loader() -> DataSnapshot:
            nonlocal calls
            calls += 1
            return snapshot(calls)

        cache = DatasetCache(loader, ttl_seconds=60)
        first = cache.get()
        cache.invalidate()

        self.assertTrue(cache.status()["stale"])
        second = cache.get()
        self.assertEqual(calls, 2)
        self.assertIsNot(first, second)

    def test_concurrent_refreshes_share_one_load(self) -> None:
        started = Event()
        release = Event()
        calls = 0

        def loader() -> DataSnapshot:
            nonlocal calls
            calls += 1
            started.set()
            if not release.wait(timeout=2):
                raise TimeoutError("Test loader was not released.")
            return snapshot(calls)

        cache = DatasetCache(loader, ttl_seconds=60)

        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(cache.get)
            self.assertTrue(started.wait(timeout=2))
            second = pool.submit(cache.get)
            release.set()

            first_result = first.result(timeout=2)
            second_result = second.result(timeout=2)

        self.assertIs(first_result, second_result)
        self.assertEqual(calls, 1)

    def test_failed_refresh_keeps_previous_complete_snapshot(self) -> None:
        calls = 0

        def loader() -> DataSnapshot:
            nonlocal calls
            calls += 1
            if calls == 1:
                return snapshot(calls)
            raise RuntimeError("simulated source failure")

        cache = DatasetCache(loader, ttl_seconds=60)
        original = cache.get()

        with self.assertRaises(DataRefreshError):
            cache.get(force_refresh=True)

        self.assertIs(cache.get(), original)
        status = cache.status()
        self.assertTrue(status["loaded"])
        self.assertIsNotNone(status["last_error"])

    def test_failed_refresh_backs_off_instead_of_retrying_every_request(self) -> None:
        calls = 0

        def loader() -> DataSnapshot:
            nonlocal calls
            calls += 1
            if calls == 1:
                return snapshot(calls)
            raise RuntimeError("simulated source failure")

        cache = DatasetCache(loader, ttl_seconds=60, failure_backoff_seconds=60)
        original = cache.get()
        cache.invalidate()

        self.assertIs(cache.get(), original)  # attempt 2 fails, stale served
        self.assertIs(cache.get(), original)  # inside backoff: no new attempt
        self.assertIs(cache.get(), original)
        self.assertEqual(calls, 2)


if __name__ == "__main__":
    unittest.main()
