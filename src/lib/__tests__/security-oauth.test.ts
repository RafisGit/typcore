import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  verifySignedTestSessionTokenForRefresh,
  validateRecoveryElapsedMs,
} from "../test-session.ts";
import {
  acquireOrRecoverTestToken,
  submitResultWithTokenRecovery,
  type FetchLike,
} from "../test-token-recovery.ts";
import {
  resolveOrCreateOAuthUser,
  sanitizeAvatarUrl,
  type OAuthAccountRecord,
  type OAuthDatabaseClient,
  type OAuthUserRecord,
} from "../oauth-service.ts";
import {
  MAX_MEMORY_CONSUMED_TOKENS,
  clearConsumedTokensMemory,
  getConsumedTokensMemorySize,
  hashTestToken,
  isTokenConsumed,
  isTokenConsumedInMemory,
  issueSignedTestSessionToken,
  markTokenConsumed,
  markTokenConsumedInMemory,
  verifySignedTestSessionToken,
} from "../test-session.ts";
import { computeWordStreamHash } from "../word-hash.ts";

function createInMemoryOAuthDb() {
  const users: OAuthUserRecord[] = [];
  const accounts: OAuthAccountRecord[] = [];
  let seq = 0;

  const client: OAuthDatabaseClient = {
    account: {
      async findUnique({ where }) {
        const { provider, providerAccountId } =
          where.provider_providerAccountId;
        const acc = accounts.find(
          (a) =>
            a.provider === provider &&
            a.providerAccountId === providerAccountId
        );
        if (!acc) return null;
        const u = users.find((usr) => usr.id === acc.userId);
        if (!u) return null;
        return { ...acc, user: { ...u } };
      },
    },
    user: {
      async update({ where, data }) {
        const idx = users.findIndex((u) => u.id === where.id);
        if (idx === -1) throw new Error("User not found");
        users[idx] = {
          ...users[idx],
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.emailVerified !== undefined
            ? { emailVerified: data.emailVerified }
            : {}),
        };
        return { ...users[idx] };
      },
    },
    async $transaction(fn) {
      return fn({
        account: {
          findUnique: client.account.findUnique,
          async create({ data }) {
            seq += 1;
            const rec: OAuthAccountRecord = {
              id: `acc_${seq}`,
              ...data,
            };
            accounts.push(rec);
            return { ...rec };
          },
        },
        user: {
          async findUnique({ where }) {
            if ("email" in where && where.email !== undefined) {
              const hit = users.find((u) => u.email === where.email);
              return hit ? { ...hit } : null;
            }
            if ("username" in where && where.username !== undefined) {
              const hit = users.find((u) => u.username === where.username);
              return hit ? { ...hit } : null;
            }
            return null;
          },
          async create({ data }) {
            seq += 1;
            const rec: OAuthUserRecord = {
              id: `user_${seq}`,
              name: data.name,
              username: data.username,
              email: data.email,
              emailVerified: data.emailVerified,
              avatarUrl: data.avatarUrl,
            };
            users.push(rec);
            return { ...rec };
          },
          update: client.user.update,
        },
      });
    },
  };

  return { users, accounts, client };
}

describe("Batch 1 signed test session tokens", () => {
  it("issues, verifies, detects tampering/expiration, and tracks consumed tokens", () => {
    const wordStreamHash = computeWordStreamHash(["alpha", "beta", "gamma"]);
    assert.equal(wordStreamHash.length, 32);
    assert.equal(
      wordStreamHash,
      computeWordStreamHash(["alpha", "beta", "gamma"])
    );
    assert.notEqual(
      wordStreamHash,
      computeWordStreamHash(["alpha", "gamma", "beta"])
    );

    const nowMs = 1_750_000_000_000;
    const issued = issueSignedTestSessionToken({
      userId: "user_1",
      mode: "time",
      modeValue: "15",
      language: "english_200",
      wordStreamHash,
      nowMs,
      ttlMs: 60_000,
    });

    const verified = verifySignedTestSessionToken(issued.testToken, nowMs + 15_000);
    assert.equal(verified.ok, true);
    if (verified.ok) {
      assert.equal(verified.claims.userId, "user_1");
      assert.equal(verified.claims.wordStreamHash, wordStreamHash);
      assert.equal(verified.claims.startedAt, nowMs);
    }

    // Tampered token fails HMAC validation
    const tampered = `${issued.testToken.slice(0, -4)}zzzz`;
    assert.equal(verifySignedTestSessionToken(tampered, nowMs + 5_000).ok, false);

    // Expired token rejected
    assert.equal(
      verifySignedTestSessionToken(issued.testToken, nowMs + 120_000).ok,
      false
    );

    // Hash utility produces stable SHA-256 hex digest without storing raw jti
    const hashed = hashTestToken(issued.jti);
    assert.equal(hashed.length, 64);
    assert.notEqual(hashed, issued.jti);
    assert.equal(hashed, hashTestToken(issued.jti));

    // Replay memory tracker
    clearConsumedTokensMemory();
    assert.equal(isTokenConsumedInMemory(issued.jti, nowMs + 1_000), false);
    markTokenConsumedInMemory(issued.jti, issued.expiresAt, nowMs + 1_000);
    assert.equal(isTokenConsumedInMemory(issued.jti, nowMs + 1_000), true);
  });

  it("evicts oldest memory nonces at MAX_MEMORY_CONSUMED_TOKENS and supports optional Redis REST nonces", async () => {
    clearConsumedTokensMemory();
    const baseMs = 1_750_000_000_000;
    const futureExp = baseMs + 300_000;

    try {
      for (let i = 0; i < MAX_MEMORY_CONSUMED_TOKENS + 25; i++) {
        markTokenConsumedInMemory(`jti_${i}`, futureExp, baseMs);
      }

      assert.equal(getConsumedTokensMemorySize(), MAX_MEMORY_CONSUMED_TOKENS);
      assert.equal(isTokenConsumedInMemory("jti_0", baseMs), false);
      assert.equal(
        isTokenConsumedInMemory(`jti_${MAX_MEMORY_CONSUMED_TOKENS + 24}`, baseMs),
        true
      );

      clearConsumedTokensMemory();

      const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
      const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
      const prevFetch = globalThis.fetch;

      const redisStore = new Map<string, string>();
      const redisRequests: Array<{ url: string; cmd: string[] }> = [];

      process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.example.com";
      process.env.UPSTASH_REDIS_REST_TOKEN = "mock_token";

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const cmd = JSON.parse(String(init?.body ?? "[]")) as string[];
        redisRequests.push({ url, cmd });

        if (cmd[0] === "GET") {
          return new Response(
            JSON.stringify({ result: redisStore.get(cmd[1]) ?? null }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }

        if (cmd[0] === "SET") {
          redisStore.set(cmd[1], cmd[2]);
          return new Response(JSON.stringify({ result: "OK" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ result: null }), { status: 400 });
      }) as typeof fetch;

      try {
        await markTokenConsumed("redis_jti_1", baseMs + 60_000, baseMs);
        assert.equal(redisRequests.length, 1);
        assert.equal(redisRequests[0]?.url, "https://mock-redis.example.com");
        assert.deepEqual(redisRequests[0]?.cmd, [
          "SET",
          "typcore:test-nonce:redis_jti_1",
          "1",
          "EX",
          "60",
          "NX",
        ]);

        // Clear local memory cache to verify Redis lookup detects replay across instances
        clearConsumedTokensMemory();
        assert.equal(await isTokenConsumed("redis_jti_1", baseMs + 5_000), true);
        assert.equal(await isTokenConsumed("redis_jti_missing", baseMs + 5_000), false);
      } finally {
        globalThis.fetch = prevFetch;
        if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
        else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
        if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
        else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
      }
    } finally {
      clearConsumedTokensMemory();
    }
  });
});

describe("Batch 1 OAuth account linking & email verification", () => {
  it("sanitizes unsafe avatar URLs and supports accounts without an email claim", async () => {
    assert.equal(sanitizeAvatarUrl("javascript:alert(1)"), null);
    assert.equal(sanitizeAvatarUrl("http://insecure.example.com/a.png"), null);
    assert.equal(
      sanitizeAvatarUrl("https://avatars.githubusercontent.com/u/123"),
      "https://avatars.githubusercontent.com/u/123"
    );

    const { users, accounts, client } = createInMemoryOAuthDb();

    // Private-email GitHub user (email: null) signs in and re-signs in cleanly via Account key
    const first = await resolveOrCreateOAuthUser(client, {
      provider: "github",
      providerAccountId: "gh_private_1",
      type: "oauth",
      name: "Private Coder",
      profileLogin: "privatecoder",
      email: null,
      emailVerified: false,
      avatarUrl: "https://avatars.githubusercontent.com/u/1",
    });

    assert.equal(first.email, null);
    assert.equal(first.username, "privatecoder");
    assert.equal(users.length, 1);
    assert.equal(accounts.length, 1);

    const second = await resolveOrCreateOAuthUser(client, {
      provider: "github",
      providerAccountId: "gh_private_1",
      type: "oauth",
      name: "Private Coder",
      profileLogin: "privatecoder",
      email: null,
      emailVerified: false,
      avatarUrl: "https://avatars.githubusercontent.com/u/1",
    });

    assert.equal(second.id, first.id);
    assert.equal(users.length, 1);
  });

  it("only links cross-provider accounts when both sides verify email, blocking hijacks", async () => {
    const { users, accounts, client } = createInMemoryOAuthDb();

    // Victim verified via Google
    const victim = await resolveOrCreateOAuthUser(client, {
      provider: "google",
      providerAccountId: "google_1",
      type: "oauth",
      name: "Alice",
      email: "Alice@Example.com",
      emailVerified: true,
      avatarUrl: "https://lh3.googleusercontent.com/a/alice",
    });
    assert.equal(victim.email, "alice@example.com");

    // Attacker tries another provider with unverified matching email -> isolated new user, NOT merged!
    const unverified = await resolveOrCreateOAuthUser(client, {
      provider: "github",
      providerAccountId: "gh_attacker",
      type: "oauth",
      name: "Bob",
      email: "alice@example.com",
      emailVerified: false,
      avatarUrl: null,
    });
    assert.notEqual(unverified.id, victim.id);
    assert.equal(unverified.email, null);
    assert.equal(users.length, 2);

    // Genuine verified GitHub user with the SAME verified email safely links to victim's account
    const linked = await resolveOrCreateOAuthUser(client, {
      provider: "github",
      providerAccountId: "gh_alice",
      type: "oauth",
      name: "Alice",
      email: "alice@example.com",
      emailVerified: true,
      avatarUrl: null,
    });
    assert.equal(linked.id, victim.id);
    assert.equal(users.length, 2);
    assert.equal(accounts.length, 3);
  });

  it("disambiguates colliding usernames with a safe unique suffix", async () => {
    const { users, client } = createInMemoryOAuthDb();

    const first = await resolveOrCreateOAuthUser(client, {
      provider: "github",
      providerAccountId: "gh_same_1",
      type: "oauth",
      name: "Alex Smith",
      profileLogin: "alex",
      email: null,
      emailVerified: false,
      avatarUrl: null,
    });
    const second = await resolveOrCreateOAuthUser(client, {
      provider: "google",
      providerAccountId: "google_same_2",
      type: "oauth",
      name: "Alex Two",
      profileLogin: "alex",
      email: "alex2@example.com",
      emailVerified: true,
      avatarUrl: null,
    });

    assert.equal(first.username, "alex");
    assert.equal(first.name, "Alex Smith");
    assert.notEqual(second.id, first.id);
    assert.notEqual(second.username, first.username);
    assert.ok(second.username.startsWith("alex_"));
    assert.equal(users.length, 2);
  });
});

describe("Test session recovery & token refresh flow", () => {
  const makeTimingSummary = (elapsedMs: number, keystrokeCount: number) => ({
    elapsedMs,
    keystrokeCount,
    flightMeanMs: 145,
    flightStdDevMs: 28,
    flightMinMs: 65,
    flightMaxMs: 310,
    dwellMeanMs: 85,
    dwellStdDevMs: 14,
    burstMaxWpm: 92,
    identicalRatio: 0.12,
  });

  it("allows refresh verification of expired tokens within stale window and validates recovery bounds", async () => {
    const { issueSignedTestSessionToken, verifySignedTestSessionToken } =
      await import("../test-session.ts");
    const t0 = 1_750_000_000_000;
    const issued = issueSignedTestSessionToken({
      mode: "time",
      modeValue: "15",
      language: "english_200",
      wordStreamHash: "hash_refresh_1",
      userId: "user_1",
      nowMs: t0,
      ttlMs: 60_000,
    });

    const expiredAt = t0 + 15 * 60_000;
    assert.equal(
      verifySignedTestSessionToken(issued.testToken, expiredAt).ok,
      false
    );

    const refreshCheck = verifySignedTestSessionTokenForRefresh(
      issued.testToken,
      expiredAt
    );
    assert.equal(refreshCheck.ok, true);
    if (refreshCheck.ok) {
      assert.equal(refreshCheck.claims.startedAt, t0);
      assert.equal(refreshCheck.claims.wordStreamHash, "hash_refresh_1");
    }

    const tooStaleCheck = verifySignedTestSessionTokenForRefresh(
      issued.testToken,
      t0 + 25 * 60 * 60_000
    );
    assert.equal(tooStaleCheck.ok, false);

    const validTimed = validateRecoveryElapsedMs("time", "15", 15_000);
    assert.ok(typeof validTimed === "number" && validTimed >= 14_250);
    assert.equal(validateRecoveryElapsedMs("time", "30", 5_000), null);
    assert.equal(validateRecoveryElapsedMs("words", "10", 700_000), null);
  });

  it("recovers missing initial testToken via /api/tests/start and submits successfully", async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      calls.push({ url, body });

      if (url === "/api/tests/start") {
        assert.equal(body.recoveryElapsedMs, 15_000);
        return new Response(JSON.stringify({ testToken: "recovered_tok_1" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      assert.equal(url, "/api/results");
      assert.equal(body.testToken, "recovered_tok_1");
      return new Response(
        JSON.stringify({ isNewPersonalBest: true, previousBestWpm: 70 }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    };

    const startParams = {
      mode: "time",
      modeValue: "15",
      language: "english_200",
      wordStreamHash: "hash_missing_start",
    };

    const acquiredState = { token: null as string | null };
    const acquired = await acquireOrRecoverTestToken({
      tokenState: acquiredState,
      startParams,
      recoveryElapsedMs: 15_000,
      fetchImpl: fetchMock,
    });
    assert.equal(acquired.ok, true);
    if (acquired.ok) {
      assert.equal(acquired.testToken, "recovered_tok_1");
    }
    assert.equal(acquiredState.token, "recovered_tok_1");

    const submitState = { token: null as string | null };
    const outcome = await submitResultWithTokenRecovery({
      tokenState: submitState,
      startParams,
      recoveryElapsedMs: 15_000,
      buildPayload: (token) => ({
        testToken: token,
        wordStreamHash: "hash_missing_start",
        mode: "time",
        modeValue: "15",
        language: "english_200",
        wpm: 78,
        rawWpm: 80,
        accuracy: 97,
        consistency: 88,
        completedWords: 20,
        correctSpaces: 19,
        correctKeystrokes: 100,
        telemetry: [],
        charStats: { correct: 97, incorrect: 3, extra: 0, missed: 0 },
        timingSummary: makeTimingSummary(15_000, 100),
      }),
      fetchImpl: fetchMock,
    });

    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.testToken, "recovered_tok_1");
      assert.equal(outcome.data.isNewPersonalBest, true);
    }
    assert.equal(calls.length, 3);
  });

  it("refreshes expired testToken on 422 TEST_SESSION_INVALID but never retries ANTI_CHEAT_REJECTED", async () => {
    const seenUrls: string[] = [];
    const fetchRefreshMock: FetchLike = async (input, init) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      seenUrls.push(url);

      if (url === "/api/results" && body.testToken === "expired_tok") {
        return new Response(
          JSON.stringify({
            code: "TEST_SESSION_INVALID",
            error: "Test session expired.",
          }),
          { status: 422, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "/api/tests/start") {
        assert.equal(body.refreshToken, "expired_tok");
        return new Response(JSON.stringify({ testToken: "refreshed_tok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url === "/api/results" && body.testToken === "refreshed_tok") {
        return new Response(
          JSON.stringify({ isNewPersonalBest: false, previousBestWpm: 90 }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    const startParams = {
      mode: "words",
      modeValue: "25",
      language: "english_200",
      wordStreamHash: "hash_words_25",
    };

    const buildWordPayload = (token: string) => ({
      testToken: token,
      wordStreamHash: "hash_words_25",
      mode: "words" as const,
      modeValue: "25",
      language: "english_200",
      wpm: 85,
      rawWpm: 88,
      accuracy: 96,
      consistency: 84,
      completedWords: 25,
      correctSpaces: 24,
      correctKeystrokes: 130,
      telemetry: [],
      charStats: { correct: 125, incorrect: 5, extra: 0, missed: 0 },
      timingSummary: makeTimingSummary(18_000, 130),
    });

    const refreshState = { token: "expired_tok" as string | null };
    const refreshed = await submitResultWithTokenRecovery({
      tokenState: refreshState,
      startParams,
      recoveryElapsedMs: 18_000,
      buildPayload: buildWordPayload,
      fetchImpl: fetchRefreshMock,
    });

    assert.equal(refreshed.ok, true);
    assert.equal(refreshState.token, "refreshed_tok");
    assert.deepEqual(seenUrls, [
      "/api/results",
      "/api/tests/start",
      "/api/results",
    ]);

    const antiCheatUrls: string[] = [];
    const fetchAntiCheatMock: FetchLike = async (input) => {
      const url = String(input);
      antiCheatUrls.push(url);
      return new Response(
        JSON.stringify({
          code: "ANTI_CHEAT_REJECTED",
          error: "Keystroke timing anomaly detected.",
        }),
        { status: 422, headers: { "Content-Type": "application/json" } }
      );
    };

    const antiCheatOutcome = await submitResultWithTokenRecovery({
      tokenState: { token: "valid_tok" },
      startParams,
      recoveryElapsedMs: 18_000,
      buildPayload: buildWordPayload,
      fetchImpl: fetchAntiCheatMock,
    });

    assert.equal(antiCheatOutcome.ok, false);
    if (!antiCheatOutcome.ok) {
      assert.equal(antiCheatOutcome.retryable, false);
      assert.equal(antiCheatOutcome.errorCode, "ANTI_CHEAT_REJECTED");
      assert.match(antiCheatOutcome.errorMessage, /anomaly/i);
    }
    assert.deepEqual(antiCheatUrls, ["/api/results"]);
  });
});
