export const MAX_MEMORY_CACHE_ENTRIES = 250;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const globalForCache = globalThis as unknown as {
  __typcoreMemoryCache?: Map<string, CacheEntry<unknown>>;
};

const memoryCache =
  globalForCache.__typcoreMemoryCache ?? new Map<string, CacheEntry<unknown>>();
globalForCache.__typcoreMemoryCache = memoryCache;

function getRedisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

function setBoundedMemoryEntry<T>(key: string, value: T, ttlSeconds: number): void {
  const now = Date.now();
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }

  if (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    for (const [entryKey, entry] of memoryCache.entries()) {
      if (entry.expiresAt <= now) {
        memoryCache.delete(entryKey);
      }
    }
    while (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey === undefined) break;
      memoryCache.delete(oldestKey);
    }
  }

  memoryCache.set(key, {
    value,
    expiresAt: now + Math.max(1, ttlSeconds) * 1000,
  });
}

export function getMemoryCacheSize(): number {
  return memoryCache.size;
}

export function clearMemoryCache(): void {
  memoryCache.clear();
}

export async function getCachedOrCompute<T>(
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>
): Promise<{ data: T; cacheHit: boolean; source: "redis" | "memory" | "db" }> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const getRes = await fetch(redis.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redis.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["GET", key]),
        cache: "no-store",
      });
      if (getRes.ok) {
        const body = (await getRes.json()) as { result?: string | null };
        if (typeof body.result === "string") {
          return {
            data: JSON.parse(body.result) as T,
            cacheHit: true,
            source: "redis",
          };
        }
      }
    } catch {
      // Fall through to memory/DB
    }
  } else {
    const hit = memoryCache.get(key);
    if (hit) {
      if (hit.expiresAt > Date.now()) {
        // Refresh insertion order for FIFO/LRU behavior
        memoryCache.delete(key);
        memoryCache.set(key, hit);
        return {
          data: hit.value as T,
          cacheHit: true,
          source: "memory",
        };
      }
      memoryCache.delete(key);
    }
  }

  const fresh = await compute();

  if (redis) {
    try {
      const setRes = await fetch(redis.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redis.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          "SET",
          key,
          JSON.stringify(fresh),
          "EX",
          Math.max(1, Math.floor(ttlSeconds)),
        ]),
        cache: "no-store",
      });
      if (!setRes.ok) {
        console.error(
          `Upstash Redis cache write returned HTTP ${setRes.status} for key "${key}".`
        );
      }
    } catch {
      // Ignore cache write network errors cleanly
    }
  } else {
    setBoundedMemoryEntry(key, fresh, ttlSeconds);
  }

  return { data: fresh, cacheHit: false, source: "db" };
}

export async function invalidateCacheKeys(keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    memoryCache.delete(key);
  }

  const redis = getRedisConfig();
  if (redis && keys.length > 0) {
    try {
      const res = await fetch(redis.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redis.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["DEL", ...keys]),
        cache: "no-store",
      });
      if (!res.ok) {
        console.error(`Upstash Redis DEL returned HTTP ${res.status}.`);
      }
    } catch {
      // Ignore cache invalidation errors
    }
  }
}
