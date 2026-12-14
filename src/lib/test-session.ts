import crypto from "node:crypto";

export const TEST_SESSION_TTL_MS = 30 * 60_000;
export const WALL_CLOCK_NETWORK_GRACE_MS = 2_500;
export const MAX_RECOVERY_ELAPSED_MS = 600_000;
export const MAX_REFRESH_STALE_MS = 24 * 60 * 60_000;

export interface TestSessionClaims {
  jti: string;
  userId: string | null;
  mode: string;
  modeValue: string;
  language: string;
  wordStreamHash: string;
  startedAt: number;
  expiresAt: number;
}

const globalForTestTokens = globalThis as unknown as {
  __typcoreTestTokenSecret?: string;
  __typcoreConsumedMemoryTokens?: Map<string, number>;
};

function getTestTokenSecret(): string {
  const configured =
    process.env.TEST_TOKEN_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim();
  if (configured) return configured;

  if (!globalForTestTokens.__typcoreTestTokenSecret) {
    globalForTestTokens.__typcoreTestTokenSecret = crypto
      .randomBytes(32)
      .toString("hex");
  }
  return globalForTestTokens.__typcoreTestTokenSecret;
}

const memoryConsumedTokens =
  globalForTestTokens.__typcoreConsumedMemoryTokens ??
  new Map<string, number>();
globalForTestTokens.__typcoreConsumedMemoryTokens = memoryConsumedTokens;

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const withPad = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  return Buffer.from(withPad, "base64").toString("utf8");
}

function signPayloadSegment(payloadB64: string, secret: string): string {
  const digest = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest();
  return base64UrlEncode(digest);
}

export function issueSignedTestSessionToken(input: {
  userId: string | null;
  mode: string;
  modeValue: string;
  language: string;
  wordStreamHash: string;
  nowMs?: number;
  startedAtMs?: number;
  ttlMs?: number;
}): {
  testToken: string;
  jti: string;
  startedAt: number;
  expiresAt: number;
} {
  const nowMs = input.nowMs ?? Date.now();
  const startedAt =
    input.startedAtMs !== undefined ? Math.round(input.startedAtMs) : nowMs;
  const ttlMs = input.ttlMs ?? TEST_SESSION_TTL_MS;
  const jti = crypto.randomBytes(16).toString("hex");
  const claims: TestSessionClaims = {
    jti,
    userId: input.userId,
    mode: input.mode,
    modeValue: input.modeValue,
    language: input.language,
    wordStreamHash: input.wordStreamHash,
    startedAt,
    expiresAt: nowMs + ttlMs,
  };

  const payloadB64 = base64UrlEncode(JSON.stringify(claims));
  const sig = signPayloadSegment(payloadB64, getTestTokenSecret());
  return {
    testToken: `${payloadB64}.${sig}`,
    jti,
    startedAt: claims.startedAt,
    expiresAt: claims.expiresAt,
  };
}

function parseAndVerifySignature(
  token: string,
  nowMs: number
):
  | { ok: true; claims: TestSessionClaims }
  | { ok: false; reason: string } {
  if (typeof token !== "string" || token.length < 20 || token.length > 2048) {
    return { ok: false, reason: "Missing or malformed test session token." };
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "Invalid test session token format." };
  }

  const [payloadB64, providedSig] = parts;
  const expectedSig = signPayloadSegment(payloadB64, getTestTokenSecret());
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { ok: false, reason: "Invalid test session signature." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    return { ok: false, reason: "Corrupted test session payload." };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, reason: "Invalid test session claims." };
  }

  const c = parsed as Record<string, unknown>;
  if (
    typeof c.jti !== "string" ||
    c.jti.length < 16 ||
    (c.userId !== null && typeof c.userId !== "string") ||
    typeof c.mode !== "string" ||
    typeof c.modeValue !== "string" ||
    typeof c.language !== "string" ||
    typeof c.wordStreamHash !== "string" ||
    typeof c.startedAt !== "number" ||
    typeof c.expiresAt !== "number" ||
    !Number.isFinite(c.startedAt) ||
    !Number.isFinite(c.expiresAt)
  ) {
    return { ok: false, reason: "Incomplete test session claims." };
  }

  if (c.startedAt > nowMs + WALL_CLOCK_NETWORK_GRACE_MS) {
    return { ok: false, reason: "Test session timestamp is in the future." };
  }

  return {
    ok: true,
    claims: {
      jti: c.jti,
      userId: c.userId,
      mode: c.mode,
      modeValue: c.modeValue,
      language: c.language,
      wordStreamHash: c.wordStreamHash,
      startedAt: c.startedAt,
      expiresAt: c.expiresAt,
    },
  };
}

export function verifySignedTestSessionToken(
  token: string,
  nowMs = Date.now()
):
  | { ok: true; claims: TestSessionClaims }
  | { ok: false; reason: string } {
  const checked = parseAndVerifySignature(token, nowMs);
  if (!checked.ok) return checked;

  if (checked.claims.expiresAt <= nowMs) {
    return { ok: false, reason: "Test session token has expired." };
  }

  return checked;
}

/**
 * Verifies HMAC integrity of a previously issued token even after TTL expiry
 * so `/api/tests/start` can mint a replacement while preserving the authentic server `startedAt`.
 */
export function verifySignedTestSessionTokenForRefresh(
  token: string,
  nowMs = Date.now(),
  maxStaleMs = MAX_REFRESH_STALE_MS
):
  | { ok: true; claims: TestSessionClaims }
  | { ok: false; reason: string } {
  const checked = parseAndVerifySignature(token, nowMs);
  if (!checked.ok) return checked;

  if (nowMs - checked.claims.expiresAt > maxStaleMs) {
    return {
      ok: false,
      reason: "Test session token is too old to refresh.",
    };
  }

  return checked;
}

export function validateRecoveryElapsedMs(
  mode: string,
  modeValue: string,
  recoveryElapsedMs: unknown
): number | null {
  if (
    typeof recoveryElapsedMs !== "number" ||
    !Number.isFinite(recoveryElapsedMs) ||
    recoveryElapsedMs < 250 ||
    recoveryElapsedMs > MAX_RECOVERY_ELAPSED_MS
  ) {
    return null;
  }

  if (mode === "time") {
    const expectedMs = Number(modeValue) * 1000;
    if (!Number.isFinite(expectedMs) || recoveryElapsedMs < expectedMs - 750) {
      return null;
    }
  }

  return Math.round(recoveryElapsedMs);
}

export const MAX_MEMORY_CONSUMED_TOKENS = 5_000;

const TEST_NONCE_REDIS_PREFIX = "typcore:test-nonce:";

function getRedisNonceConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

/**
 * Checks whether a token JTI is already consumed in this instance's memory cache
 * without blocking persistence if a DB transaction is available to enforce it globally.
 */
export function isTokenConsumedInMemory(jti: string, nowMs = Date.now()): boolean {
  const exp = memoryConsumedTokens.get(jti);
  if (exp === undefined) return false;
  if (exp <= nowMs) {
    memoryConsumedTokens.delete(jti);
    return false;
  }
  memoryConsumedTokens.delete(jti);
  memoryConsumedTokens.set(jti, exp);
  return true;
}

export function markTokenConsumedInMemory(
  jti: string,
  expiresAtMs: number,
  nowMs = Date.now()
): void {
  if (memoryConsumedTokens.has(jti)) {
    memoryConsumedTokens.delete(jti);
  }

  if (memoryConsumedTokens.size >= MAX_MEMORY_CONSUMED_TOKENS) {
    for (const [k, exp] of memoryConsumedTokens.entries()) {
      if (exp <= nowMs) {
        memoryConsumedTokens.delete(k);
      }
    }
    while (memoryConsumedTokens.size >= MAX_MEMORY_CONSUMED_TOKENS) {
      const oldestKey = memoryConsumedTokens.keys().next().value;
      if (oldestKey === undefined) break;
      memoryConsumedTokens.delete(oldestKey);
    }
  }

  memoryConsumedTokens.set(jti, expiresAtMs);
}

export function clearConsumedTokensMemory(): void {
  memoryConsumedTokens.clear();
}

export function getConsumedTokensMemorySize(): number {
  return memoryConsumedTokens.size;
}

export function hashTestToken(tokenOrJti: string): string {
  return crypto.createHash("sha256").update(tokenOrJti).digest("hex");
}

/**
 * Checks both bounded process memory and optional Redis REST store
 * (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`) to reject replayed test JTIs.
 */
export async function isTokenConsumed(
  jti: string,
  nowMs = Date.now()
): Promise<boolean> {
  if (isTokenConsumedInMemory(jti, nowMs)) {
    return true;
  }

  const redis = getRedisNonceConfig();
  if (!redis) return false;

  try {
    const res = await fetch(redis.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redis.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["GET", `${TEST_NONCE_REDIS_PREFIX}${jti}`]),
      cache: "no-store",
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { result?: string | null };
    if (typeof body.result === "string" && body.result.length > 0) {
      markTokenConsumedInMemory(jti, nowMs + 60_000, nowMs);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Records a consumed test JTI in bounded process memory and optional Redis REST store
 * with a TTL matching the token expiration.
 */
export async function markTokenConsumed(
  jti: string,
  expiresAtMs: number,
  nowMs = Date.now()
): Promise<void> {
  markTokenConsumedInMemory(jti, expiresAtMs, nowMs);

  const redis = getRedisNonceConfig();
  if (!redis) return;

  const ttlSeconds = Math.max(1, Math.ceil((expiresAtMs - nowMs) / 1000));
  try {
    await fetch(redis.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redis.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "SET",
        `${TEST_NONCE_REDIS_PREFIX}${jti}`,
        "1",
        "EX",
        String(ttlSeconds),
        "NX",
      ]),
      cache: "no-store",
    });
  } catch {
    // Non-fatal: PostgreSQL ConsumedTestToken and bounded memory remain authoritative
  }
}
