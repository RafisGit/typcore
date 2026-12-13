import { describe, it } from "node:test";
import assert from "node:assert/strict";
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
