export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

const globalForRateLimit = globalThis as unknown as {
  __typcoreRateLimitStore?: Map<string, number[]>;
};

const memoryStore =
  globalForRateLimit.__typcoreRateLimitStore ?? new Map<string, number[]>();
globalForRateLimit.__typcoreRateLimitStore = memoryStore;

const IP_TOKEN_RE = /^[a-fA-F0-9:.]{3,64}$/;

function sanitizeIpToken(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let token = raw.trim();
  if (!token) return null;

  // Handle IPv4 with port (e.g. "203.0.113.10:54321") or bracketed IPv6 "[::1]:5432"
  if (token.startsWith("[")) {
    const closeIdx = token.indexOf("]");
    if (closeIdx > 1) {
      token = token.slice(1, closeIdx);
    }
  } else if (token.includes(".") && token.includes(":")) {
    token = token.split(":")[0] ?? token;
  }

  return IP_TOKEN_RE.test(token) ? token.toLowerCase() : null;
}

function getTrustedProxyHops(): number {
  const parsed = Number(process.env.TRUSTED_PROXY_HOPS ?? "1");
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
    return 1;
  }
  return parsed;
}

/**
 * Extracts client IP safely from edge-verified single-value headers first, then
 * selects the right-hand hop appended by configured trusted proxies in X-Forwarded-For
 * so spoofed leftmost client headers cannot evade rate limits.
 * Returns null when no valid proxy IP header is present.
 */
export function extractTrustedClientIp(request: Request): string | null {
  const verifiedHeaders = [
    "cf-connecting-ip",
    "x-vercel-forwarded-for",
    "fly-client-ip",
    "true-client-ip",
  ];

  for (const headerName of verifiedHeaders) {
    const candidate = request.headers.get(headerName);
    if (candidate) {
      const first = candidate.split(",")[0];
      const ip = sanitizeIpToken(first);
      if (ip) return ip;
    }
  }

  const realIp = sanitizeIpToken(request.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((part) => sanitizeIpToken(part))
      .filter((ip): ip is string => ip !== null);

    if (hops.length > 0) {
      const trustedHops = getTrustedProxyHops();
      const targetIdx = Math.max(0, hops.length - trustedHops);
      return hops[targetIdx];
    }
  }

  return null;
}

export const extractClientIp = extractTrustedClientIp;

/**
 * Builds a rate-limit identifier preferring trusted IP and falling back to an
 * unshared header fingerprint so missing-header requests don't lock out every
 * direct/local user via a single shared "unknown" bucket.
 */
export function buildRequestClientBucket(
  prefix: string,
  request: Request
): string {
  const ip = extractTrustedClientIp(request);
  if (ip) {
    return `${prefix}:ip:${ip}`;
  }

  const ua = request.headers.get("user-agent")?.slice(0, 120) ?? "no-ua";
  const lang = request.headers.get("accept-language")?.slice(0, 32) ?? "";
  const chUa = request.headers.get("sec-ch-ua")?.slice(0, 64) ?? "";
  const raw = `${ua}|${lang}|${chUa}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash = Math.imul(hash ^ raw.charCodeAt(i), 0x01000193) >>> 0;
  }
  return `${prefix}:anon:${hash.toString(16)}`;
}

async function checkUpstashRedisRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  try {
    const windowBucket = Math.floor(Date.now() / windowMs);
    const redisKey = `rl:${key}:${windowBucket}`;
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, windowMs],
      ]),
      cache: "no-store",
    });
    if (!res.ok) return null;

    const payload = (await res.json()) as Array<{ result?: number }>;
    const count = Number(payload?.[0]?.result ?? 1);
    const allowed = count <= limit;
    const remaining = Math.max(0, limit - count);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((windowMs - (Date.now() % windowMs)) / 1000)
    );

    return { allowed, limit, remaining, retryAfterSeconds };
  } catch {
    return null;
  }
}

/**
 * Sliding-window rate limiter supporting Upstash Redis REST with an automatic
 * bounded in-memory fallback for single-node deployments.
 */
export async function checkRateLimit(
  key: string,
  limit = 10,
  windowMs = 60_000
): Promise<RateLimitResult> {
  const redisResult = await checkUpstashRedisRateLimit(key, limit, windowMs);
  if (redisResult) return redisResult;

  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (memoryStore.get(key) ?? []).filter(
    (ts) => ts > windowStart
  );

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    memoryStore.set(key, timestamps);
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  timestamps.push(now);
  memoryStore.set(key, timestamps);

  // Opportunistic cleanup and strict cap so memory stays bounded across many unique keys
  if (memoryStore.size > 2000) {
    for (const [entryKey, list] of memoryStore.entries()) {
      const fresh = list.filter((ts) => ts > windowStart);
      if (fresh.length === 0) memoryStore.delete(entryKey);
      else memoryStore.set(entryKey, fresh);
    }
    while (memoryStore.size > 2000) {
      const oldestKey = memoryStore.keys().next().value;
      if (oldestKey === undefined) break;
      memoryStore.delete(oldestKey);
    }
  }

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function getRateLimitMemorySize(): number {
  return memoryStore.size;
}

export function clearRateLimitMemory(): void {
  memoryStore.clear();
}
