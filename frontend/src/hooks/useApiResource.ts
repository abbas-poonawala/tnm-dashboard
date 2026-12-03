import { useCallback, useEffect, useState } from "react";

type CacheEntry = {
  value: unknown;
  expiresAt: number;
};

const CACHE_TTL_MS = 30_000;
const MAX_CACHE_ENTRIES = 64;
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();

function isFresh(entry: CacheEntry | undefined): entry is CacheEntry {
  return entry !== undefined && entry.expiresAt > Date.now();
}

function saveCache(key: string, value: unknown): void {
  cache.delete(key);
  cache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

function requestResource<T>(
  key: string,
  fetcher: () => Promise<T>,
  forceRefresh: boolean
): Promise<T> {
  const cached = cache.get(key);
  if (!forceRefresh && isFresh(cached)) {
    return Promise.resolve(cached.value as T);
  }

  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;

  const request = fetcher()
    .then((value) => {
      saveCache(key, value);
      return value;
    })
    .finally(() => {
      if (inFlight.get(key) === request) inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The request failed unexpectedly.";
}

export interface ApiResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useApiResource<T>(
  key: string,
  fetcher: () => Promise<T>,
  enabled = true
): ApiResource<T> {
  const initialCache = cache.get(key);
  const [data, setData] = useState<T | null>(
    () => enabled && initialCache ? initialCache.value as T : null
  );
  const [loading, setLoading] = useState(
    () => enabled && !isFresh(initialCache)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!enabled) {
      setData(null);
      setError(null);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const cached = cache.get(key);
    setData(cached ? cached.value as T : null);
    setError(null);

    if (isFresh(cached)) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    requestResource(key, fetcher, false)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((requestError: unknown) => {
        if (active) setError(errorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [enabled, fetcher, key]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const value = await requestResource(key, fetcher, true);
      setData(value);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [enabled, fetcher, key]);

  return { data, loading, error, refresh };
}
