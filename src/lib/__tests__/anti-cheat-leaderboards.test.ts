import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  summarizeKeystrokeTimings,
  validateAntiCheat,
} from "../anti-cheat.ts";
import {
  clearMemoryCache,
  getCachedOrCompute,
  getMemoryCacheSize,
  invalidateCacheKeys,
  MAX_MEMORY_CACHE_ENTRIES,
} from "../cache.ts";
import * as leaderboardMeta from "../leaderboard-meta.ts";
import {
  LEADERBOARD_TABS,
  getLeaderboardCacheKey,
  getLeaderboardData,
  getTargetSecondsForLeaderboardTab,
  invalidateAllLeaderboards,
  isValidLeaderboardLanguage,
  isValidLeaderboardTab,
  type LeaderboardDatabaseClient,
} from "../leaderboards-service.ts";
import {
  buildRequestClientBucket,
  checkRateLimit,
  clearRateLimitMemory,
  extractClientIp,
  extractTrustedClientIp,
  getRateLimitMemorySize,
} from "../rate-limit.ts";

describe("Phase 5 anti-cheat engine", () => {
  const buildTelemetry = (seconds: number, netWpm: number, rawWpm: number) =>
    Array.from({ length: seconds }, (_, i) => ({
      second: i + 1,
      wpm: netWpm,
      rawWpm,
      errorsCount: i === 1 ? 1 : 0,
    }));

  it("accepts natural human keystroke variance and recomputes matching metrics", () => {
    const summary = summarizeKeystrokeTimings(
      [112, 146, 94, 169, 124, 138, 108, 155, 99, 134, 119, 142],
      [61, 75, 58, 82, 67, 73, 64, 78, 59, 71, 66, 70],
      30_000,
      235
    );
    assert.ok(summary.flightStdDevMs >= 5);
    assert.ok(summary.identicalRatio <= 0.85);
    assert.ok(summary.burstMaxWpm < 260);

    // 180 correct + 44 correctSpaces = 224 => 224/5/0.5 = 89.6 -> 90 WPM
    // 235 keystrokes / 5 / 0.5 = 94 Raw WPM, 226/235 = 96% Acc
    const verdict = validateAntiCheat({
      mode: "time",
      modeValue: "30",
      wpm: 90,
      rawWpm: 94,
      accuracy: 96,
      consistency: 100,
      charStats: { correct: 180, incorrect: 4, extra: 1, missed: 0 },
      completedWords: 45,
      correctSpaces: 44,
      correctKeystrokes: 226,
      telemetry: buildTelemetry(30, 90, 94),
      timingSummary: summary,
    });
    assert.deepEqual(verdict, {
      ok: true,
      computed: {
        wpm: 90,
        rawWpm: 94,
        accuracy: 96,
        consistency: 100,
      },
    });
  });

  it("rejects impossible >260 WPM scores and impossible keystroke bursts", () => {
    const highWpm = validateAntiCheat({
      mode: "time",
      modeValue: "15",
      wpm: 275,
      rawWpm: 280,
      accuracy: 98,
      consistency: 100,
      charStats: { correct: 280, incorrect: 0, extra: 0, missed: 0 },
      completedWords: 68,
      correctSpaces: 64,
      correctKeystrokes: 344,
      telemetry: buildTelemetry(15, 275, 280),
      timingSummary: summarizeKeystrokeTimings(
        [100, 130, 88, 145, 115, 122, 95, 138, 104, 126],
        [50, 62, 55, 68, 59],
        15_000,
        350
      ),
    });
    assert.equal(highWpm.ok, false);

    // Fast human alternating-hand 10-keystroke digraph roll (42ms/key = 286 WPM short roll)
    // within a broader 25+ interval test stays calibrated under MAX_ALLOWED_BURST_WPM (330)
    const fastDigraphHuman = validateAntiCheat({
      mode: "time",
      modeValue: "15",
      wpm: 136,
      rawWpm: 140,
      accuracy: 98,
      consistency: 100,
      charStats: { correct: 140, incorrect: 1, extra: 0, missed: 0 },
      completedWords: 32,
      correctSpaces: 30,
      correctKeystrokes: 171,
      telemetry: buildTelemetry(15, 136, 140),
      timingSummary: summarizeKeystrokeTimings(
        [
          42, 43, 41, 44, 42, 43, 40, 44, 42, 43,
          84, 96, 78, 102, 88, 92, 79, 105, 86, 94,
          90, 82, 99, 85, 91, 87,
        ],
        [52, 61, 49, 64, 58, 55],
        15_000,
        175
      ),
    });
    assert.equal(fastDigraphHuman.ok, true);

    // Sub-25ms scripted bot burst (>500 WPM burst) still triggers rejection
    const impossibleBurst = validateAntiCheat({
      mode: "time",
      modeValue: "15",
      wpm: 110,
      rawWpm: 116,
      accuracy: 96,
      consistency: 100,
      charStats: { correct: 115, incorrect: 2, extra: 0, missed: 0 },
      completedWords: 27,
      correctSpaces: 23,
      correctKeystrokes: 139,
      telemetry: buildTelemetry(15, 110, 116),
      timingSummary: summarizeKeystrokeTimings(
        [12, 18, 14, 21, 11, 19, 15, 22, 13, 17, 160, 210],
        [45, 58, 49, 64, 52],
        15_000,
        145
      ),
    });
    assert.equal(impossibleBurst.ok, false);
  });

  it("rejects ranked submissions below minimum keystrokes (<20) or minimum duration", () => {
    const shortRankedBypass = validateAntiCheat({
      mode: "words",
      modeValue: "10",
      wpm: 253,
      rawWpm: 253,
      accuracy: 100,
      consistency: 100,
      charStats: { correct: 8, incorrect: 0, extra: 0, missed: 0 },
      completedWords: 10,
      correctSpaces: 0,
      correctKeystrokes: 8,
      telemetry: [{ second: 0.4, wpm: 253, rawWpm: 253, errorsCount: 0 }],
      timingSummary: summarizeKeystrokeTimings(
        [48, 52, 41, 49, 44, 55, 42],
        [20, 25, 22],
        380,
        8
      ),
    });
    assert.equal(shortRankedBypass.ok, false);
  });

  it("rejects robotic uniform keystroke intervals", () => {
    const roboticSummary = summarizeKeystrokeTimings(
      [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
      [50, 50, 50, 50, 50, 50],
      15_000,
      125
    );
    assert.equal(roboticSummary.flightStdDevMs, 0);
    assert.equal(roboticSummary.identicalRatio, 1);

    const verdict = validateAntiCheat({
      mode: "time",
      modeValue: "15",
      wpm: 96,
      rawWpm: 100,
      accuracy: 98,
      consistency: 100,
      charStats: { correct: 100, incorrect: 1, extra: 0, missed: 0 },
      completedWords: 24,
      correctSpaces: 20,
      correctKeystrokes: 123,
      telemetry: buildTelemetry(15, 96, 100),
      timingSummary: roboticSummary,
    });
    assert.equal(verdict.ok, false);
  });

  it("rejects tampered elapsed durations, WPM/rawWpm/accuracy mismatches, and undercounted keystrokes", () => {
    const validSummary = summarizeKeystrokeTimings(
      [115, 149, 98, 170, 125, 141, 107, 158, 96, 133, 121],
      [60, 72, 57, 79, 66, 70],
      30_000,
      235
    );

    const wrongDuration = validateAntiCheat({
      mode: "time",
      modeValue: "60",
      wpm: 45,
      rawWpm: 47,
      accuracy: 96,
      consistency: 100,
      charStats: { correct: 180, incorrect: 2, extra: 0, missed: 0 },
      completedWords: 45,
      correctSpaces: 44,
      correctKeystrokes: 226,
      telemetry: buildTelemetry(30, 45, 47),
      timingSummary: validSummary,
    });
    assert.equal(wrongDuration.ok, false);

    const inflatedWpm = validateAntiCheat({
      mode: "time",
      modeValue: "30",
      wpm: 185,
      rawWpm: 190,
      accuracy: 98,
      consistency: 100,
      charStats: { correct: 100, incorrect: 2, extra: 0, missed: 0 },
      completedWords: 24,
      correctSpaces: 20,
      correctKeystrokes: 230,
      telemetry: buildTelemetry(30, 185, 190),
      timingSummary: validSummary,
    });
    assert.equal(inflatedWpm.ok, false);

    const fakeRawWpm = validateAntiCheat({
      mode: "time",
      modeValue: "30",
      wpm: 90,
      rawWpm: 90, // true rawWpm for 235 keys in 30s is 94
      accuracy: 96,
      consistency: 100,
      charStats: { correct: 180, incorrect: 4, extra: 1, missed: 0 },
      completedWords: 45,
      correctSpaces: 44,
      correctKeystrokes: 226,
      telemetry: buildTelemetry(30, 90, 94),
      timingSummary: validSummary,
    });
    assert.equal(fakeRawWpm.ok, false);

    const insufficientKeys = validateAntiCheat({
      mode: "time",
      modeValue: "30",
      wpm: 88,
      rawWpm: 92,
      accuracy: 96,
      consistency: 100,
      charStats: { correct: 220, incorrect: 10, extra: 5, missed: 0 },
      completedWords: 45,
      correctSpaces: 0,
      correctKeystrokes: 48,
      telemetry: buildTelemetry(30, 88, 92),
      timingSummary: summarizeKeystrokeTimings(
        [115, 149, 98, 170, 125, 141, 107, 158, 96, 133],
        [60, 72, 57, 79],
        30_000,
        50
      ),
    });
    assert.equal(insufficientKeys.ok, false);
  });
});

describe("Phase 5 rate limiting and cache", () => {
  it("enforces sliding-window rate limits with in-memory fallback", async () => {
    const key = `test-rl-${Date.now()}-${Math.random()}`;
    const r1 = await checkRateLimit(key, 2, 60_000);
    const r2 = await checkRateLimit(key, 2, 60_000);
    const r3 = await checkRateLimit(key, 2, 60_000);

    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);
    assert.ok(r3.retryAfterSeconds >= 1);
  });

  it("caches values in memory and recomputes after key invalidation", async () => {
    const now = new Date("2026-11-30T10:00:00.000Z");
    await invalidateAllLeaderboards(now);

    const key = `cache-test-${Date.now()}`;
    let calls = 0;

    const first = await getCachedOrCompute(key, 30, async () => {
      calls += 1;
      return { seq: calls };
    });
    const second = await getCachedOrCompute(key, 30, async () => {
      calls += 1;
      return { seq: calls };
    });

    assert.equal(first.cacheHit, false);
    assert.equal(first.source, "db");
    assert.equal(second.cacheHit, true);
    assert.equal(second.source, "memory");
    assert.equal(second.data.seq, 1);
    assert.equal(calls, 1);

    // Bounded in-memory cache never grows unbounded
    clearMemoryCache();
    for (let i = 0; i < MAX_MEMORY_CACHE_ENTRIES + 40; i++) {
      await getCachedOrCompute(`bound-${i}`, 30, async () => ({ i }));
    }
    assert.ok(getMemoryCacheSize() <= MAX_MEMORY_CACHE_ENTRIES);
    clearMemoryCache();
  });

  it("extracts trusted proxy IPs safely and sends Upstash Redis SET/GET/DEL in POST JSON body", async () => {
    const spoofedReq = new Request("https://typcore.example/api/results", {
      headers: {
        "x-forwarded-for": "9.9.9.9, 203.0.113.42",
      },
    });
    assert.equal(extractTrustedClientIp(spoofedReq), "203.0.113.42");

    const cfReq = new Request("https://typcore.example/api/results", {
      headers: {
        "cf-connecting-ip": "198.51.100.77",
        "x-forwarded-for": "1.2.3.4",
      },
    });
    assert.equal(extractTrustedClientIp(cfReq), "198.51.100.77");

    const directReqA = new Request("http://localhost:3000/api/leaderboards", {
      headers: { "user-agent": "ClientA/1.0" },
    });
    const directReqB = new Request("http://localhost:3000/api/leaderboards", {
      headers: { "user-agent": "ClientB/1.0" },
    });
    assert.equal(extractClientIp(directReqA), null);
    assert.equal(extractTrustedClientIp(directReqA), null);
    assert.notEqual(
      buildRequestClientBucket("lb", directReqA),
      buildRequestClientBucket("lb", directReqB)
    );

    const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
    const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    const prevFetch = globalThis.fetch;
    const recordedCalls: Array<{ url: string; body: unknown }> = [];

    process.env.UPSTASH_REDIS_REST_URL = "https://redis.upstash.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "secret-token";
    globalThis.fetch = (async (input: URL | RequestInfo, init?: RequestInit) => {
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : null;
      recordedCalls.push({ url: String(input), body: parsedBody });
      if (Array.isArray(parsedBody) && parsedBody[0] === "GET") {
        return new Response(JSON.stringify({ result: null }), { status: 200 });
      }
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }) as typeof fetch;

    try {
      const res = await getCachedOrCompute("lb:test-key", 30, async () => [
        { rank: 1, wpm: 150, username: "alice", avatarUrl: "https://example.com/a.png" },
      ]);
      assert.equal(res.cacheHit, false);
      await invalidateCacheKeys(["lb:test-key", "lb:all-time-15s"]);

      assert.equal(recordedCalls.length, 3);
      assert.equal(recordedCalls[0].url, "https://redis.upstash.test");
      assert.deepEqual(recordedCalls[0].body, ["GET", "lb:test-key"]);
      assert.equal(recordedCalls[1].url, "https://redis.upstash.test");
      assert.equal((recordedCalls[1].body as string[])[0], "SET");
      assert.equal((recordedCalls[1].body as string[])[1], "lb:test-key");
      assert.equal((recordedCalls[1].body as unknown[])[3], "EX");
      assert.equal((recordedCalls[1].body as unknown[])[4], 30);
      assert.equal(recordedCalls[2].url, "https://redis.upstash.test");
      assert.deepEqual(recordedCalls[2].body, [
        "DEL",
        "lb:test-key",
        "lb:all-time-15s",
      ]);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
      if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    }

    // Flood unique keys to confirm rate-limit store stays bounded at 2,000 entries
    clearRateLimitMemory();
    for (let i = 0; i < 2_050; i++) {
      await checkRateLimit(`flood:${i}:${Date.now()}`, 5, 60_000);
    }
    assert.ok(getRateLimitMemorySize() <= 2_000);
    clearRateLimitMemory();
  });
});

function createInMemoryLeaderboardDb(today: Date): LeaderboardDatabaseClient {
  const users = Array.from({ length: 52 }, (_, idx) => ({
    id: `user_${idx + 1}`,
    username: `typist_${String(idx + 1).padStart(2, "0")}`,
    avatarUrl: null as string | null,
  }));

  const pb15Rows = users.map((u, idx) => ({
    userId: u.id,
    mode: "time",
    modeValue: "15",
    bestWpm: 160 - idx,
    updatedAt: new Date(today.getTime() - idx * 60_000),
    user: u,
    result: {
      rawWpm: 165 - idx,
      accuracy: 98,
      consistency: 91,
      createdAt: new Date(today.getTime() - idx * 60_000),
    },
  }));

  const pb30Rows = users.slice(0, 52).map((u, idx) => ({
    userId: u.id,
    mode: "time",
    modeValue: "30",
    bestWpm: 150 - idx,
    updatedAt: new Date(today.getTime() - idx * 60_000),
    user: u,
    result: {
      rawWpm: 155 - idx,
      accuracy: 98,
      consistency: 92,
      createdAt: new Date(today.getTime() - idx * 60_000),
    },
  }));

  const pb60Rows = users.slice(0, 5).map((u, idx) => ({
    userId: u.id,
    mode: "time",
    modeValue: "60",
    bestWpm: 140 - idx * 3,
    updatedAt: new Date(today.getTime() - idx * 60_000),
    user: u,
    result: {
      rawWpm: 144 - idx * 3,
      accuracy: 97,
      consistency: 93,
      createdAt: new Date(today.getTime() - idx * 60_000),
    },
  }));

  const pbPools: Record<string, typeof pb15Rows> = {
    "15": pb15Rows,
    "30": pb30Rows,
    "60": pb60Rows,
  };

  const dailyResults = [
    {
      userId: "user_1",
      mode: "time",
      modeValue: "15",
      wpm: 152,
      rawWpm: 158,
      accuracy: 99,
      consistency: 94,
      isRankedEligible: true,
      createdAt: new Date(today.getTime() + 1000),
      user: users[0],
    },
    {
      userId: "user_1",
      mode: "time",
      modeValue: "30",
      wpm: 138,
      rawWpm: 142,
      accuracy: 97,
      consistency: 90,
      isRankedEligible: true,
      createdAt: new Date(today.getTime() + 2000),
      user: users[0],
    },
    {
      userId: "user_2",
      mode: "words",
      modeValue: "25",
      wpm: 164,
      rawWpm: 170,
      accuracy: 98,
      consistency: 92,
      isRankedEligible: true,
      createdAt: new Date(today.getTime() + 3000),
      user: users[1],
    },
    {
      userId: "user_3",
      mode: "quote",
      modeValue: "short",
      wpm: 210,
      rawWpm: 215,
      accuracy: 100,
      consistency: 95,
      isRankedEligible: false,
      createdAt: new Date(today.getTime() + 4000),
      user: users[2],
    },
  ];

  return {
    personalBest: {
      async findMany({ where, take }) {
        const pool = pbPools[where.modeValue] ?? pb60Rows;
        return [...pool]
          .sort((a, b) => b.bestWpm - a.bestWpm)
          .slice(0, take);
      },
      async findUnique({ where }) {
        const target = where.userId_mode_modeValue;
        const pool = pbPools[target.modeValue] ?? pb60Rows;
        const hit = pool.find(
          (r) =>
            r.userId === target.userId &&
            r.mode === target.mode &&
            r.modeValue === target.modeValue
        );
        return hit
          ? {
              bestWpm: hit.bestWpm,
              updatedAt: hit.updatedAt,
              result: { accuracy: hit.result.accuracy },
            }
          : null;
      },
      async count({ where }) {
        const pool = pbPools[where.modeValue] ?? pb60Rows;
        return pool.filter((r) => {
          if (where.OR) {
            return where.OR.some((branch) => {
              if ("bestWpm" in branch && typeof branch.bestWpm === "object") {
                return r.bestWpm > branch.bestWpm.gt;
              }
              if (
                "bestWpm" in branch &&
                typeof branch.bestWpm === "number" &&
                "updatedAt" in branch
              ) {
                return (
                  r.bestWpm === branch.bestWpm &&
                  r.updatedAt.getTime() < branch.updatedAt.lt.getTime()
                );
              }
              return false;
            });
          }
          if (where.bestWpm) {
            return r.bestWpm > where.bestWpm.gt;
          }
          return false;
        }).length;
      },
    },
    testResult: {
      async findMany({ where, distinct, take }) {
        let filtered = dailyResults.filter(
          (r) =>
            (!where.createdAt || r.createdAt >= where.createdAt.gte) &&
            (where.isRankedEligible === undefined ||
              r.isRankedEligible === where.isRankedEligible) &&
            (!where.mode ||
              (typeof where.mode === "string"
                ? r.mode === where.mode
                : where.mode.in.includes(r.mode)))
        );
        filtered.sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy);
        if (distinct?.includes("userId")) {
          const seen = new Set<string>();
          filtered = filtered.filter((r) => {
            if (seen.has(r.userId)) return false;
            seen.add(r.userId);
            return true;
          });
        }
        return take !== undefined ? filtered.slice(0, take) : filtered;
      },
      async findFirst({ where }) {
        const rows = dailyResults
          .filter(
            (r) =>
              r.userId === where.userId &&
              (!where.createdAt || r.createdAt >= where.createdAt.gte) &&
              (where.isRankedEligible === undefined ||
                r.isRankedEligible === where.isRankedEligible) &&
              (!where.mode ||
                (typeof where.mode === "string"
                  ? r.mode === where.mode
                  : where.mode.in.includes(r.mode)))
          )
          .sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy);
        return rows[0]
          ? {
              wpm: rows[0].wpm,
              accuracy: rows[0].accuracy,
              createdAt: rows[0].createdAt,
            }
          : null;
      },
    },
  };
}

describe("Phase 5 leaderboards service", () => {
  it("validates tab identifiers and builds ranked All-Time and Daily Top 50 views", async () => {
    assert.equal(isValidLeaderboardTab("all-time-15s"), true);
    assert.equal(isValidLeaderboardTab("all-time-30s"), true);
    assert.equal(isValidLeaderboardTab("all-time-60s"), true);
    assert.equal(isValidLeaderboardTab("daily-top-50"), true);
    assert.equal(isValidLeaderboardTab("invalid-tab"), false);
    assert.deepEqual(
      LEADERBOARD_TABS.map((t) => t.id),
      ["all-time-15s", "all-time-30s", "all-time-60s", "daily-top-50"]
    );
    assert.equal(getTargetSecondsForLeaderboardTab("all-time-15s"), "15");
    assert.equal(getTargetSecondsForLeaderboardTab("all-time-30s"), "30");
    assert.equal(getTargetSecondsForLeaderboardTab("all-time-60s"), "60");
    assert.equal(getTargetSecondsForLeaderboardTab("daily-top-50"), null);

    const today = new Date("2026-11-30T12:00:00.000Z");
    await invalidateAllLeaderboards(today);
    const db = createInMemoryLeaderboardDb(today);

    // Top 50 cut + logged-in user ranked #52 outside Top 50
    const allTime15s = await getLeaderboardData(db, "all-time-15s", "user_52", today);
    assert.equal(allTime15s.entries.length, 50);
    assert.equal(allTime15s.entries[0].rank, 1);
    assert.equal(allTime15s.entries[0].wpm, 160);
    assert.equal(allTime15s.entries[49].rank, 50);
    assert.ok(allTime15s.currentUserRank);
    assert.equal(allTime15s.currentUserRank.inTop50, false);
    assert.equal(allTime15s.currentUserRank.rank, 52);
    assert.equal(allTime15s.currentUserRank.wpm, 109);

    // All-Time 30s queries modeValue="30", hits DB cleanly, caches under lb:all-time-30s, and tracks outside-Top-50 rank
    const allTime30sCold = await getLeaderboardData(db, "all-time-30s", "user_51", today);
    assert.equal(allTime30sCold.tab, "all-time-30s");
    assert.equal(allTime30sCold.cacheSource, "db");
    assert.equal(allTime30sCold.entries.length, 50);
    assert.equal(allTime30sCold.entries[0].modeValue, "30");
    assert.equal(allTime30sCold.entries[0].wpm, 150);
    assert.equal(allTime30sCold.currentUserRank?.inTop50, false);
    assert.equal(allTime30sCold.currentUserRank?.rank, 51);
    assert.equal(allTime30sCold.currentUserRank?.wpm, 100);

    const allTime30sCached = await getLeaderboardData(db, "all-time-30s", "user_3", today);
    assert.equal(allTime30sCached.cacheSource, "memory");
    assert.equal(allTime30sCached.currentUserRank?.rank, 3);
    assert.equal(allTime30sCached.currentUserRank?.inTop50, true);

    await invalidateAllLeaderboards(today);
    const allTime30sRevalidated = await getLeaderboardData(db, "all-time-30s", "user_3", today);
    assert.equal(allTime30sRevalidated.cacheSource, "db");

    // Highlighted user inside All-Time 60s
    const allTime60s = await getLeaderboardData(db, "all-time-60s", "user_2", today);
    assert.equal(allTime60s.entries.length, 5);
    assert.equal(allTime60s.entries[1].isCurrentUser, true);
    assert.equal(allTime60s.currentUserRank?.rank, 2);
    assert.equal(allTime60s.currentUserRank?.inTop50, true);

    // Daily Top 50 deduplicates per user keeping highest ranked-eligible score today
    const daily = await getLeaderboardData(db, "daily-top-50", "user_1", today);
    assert.equal(daily.entries.length, 2);
    assert.equal(daily.entries.some((e) => e.userId === "user_3"), false);
    assert.equal(daily.entries[0].userId, "user_2");
    assert.equal(daily.entries[0].wpm, 164);
    assert.equal(daily.entries[1].userId, "user_1");
    assert.equal(daily.entries[1].wpm, 152);
    assert.equal(daily.entries[1].isCurrentUser, true);
    assert.equal(daily.currentUserRank?.rank, 2);
  });

  it("uses SQL DISTINCT ON for daily-top-50 when $queryRaw exists and breaks ties accurately outside Top 50", async () => {
    const today = new Date("2026-11-30T14:00:00.000Z");
    await invalidateAllLeaderboards(today);

    const tiedUsers = Array.from({ length: 53 }, (_, idx) => ({
      userId: `u_${idx + 1}`,
      mode: "time",
      modeValue: "15",
      bestWpm: 120, // All tied at 120 WPM
      updatedAt: new Date(today.getTime() + idx * 1000),
      user: { id: `u_${idx + 1}`, username: `u_${idx + 1}`, avatarUrl: null },
      result: {
        rawWpm: 125,
        accuracy: 98,
        consistency: 90,
        createdAt: new Date(today.getTime() + idx * 1000),
      },
    }));

    let capturedDailySql = "";
    const sqlMockDb: LeaderboardDatabaseClient = {
      async $queryRaw<T = unknown>(query: TemplateStringsArray) {
        const sql = query.join("?");
        if (sql.includes("DISTINCT ON")) {
          capturedDailySql = sql;
        }
        if (sql.includes("COUNT(*)")) {
          return [{ ahead: 60 }] as T;
        }
        return [
          {
            userId: "u_1",
            username: "u_1",
            avatarUrl: null,
            wpm: 175,
            rawWpm: 180,
            accuracy: 99,
            consistency: 95,
            mode: "time",
            modeValue: "15",
            createdAt: today,
          },
        ] as T;
      },
      personalBest: {
        async findMany({ take }) {
          return [...tiedUsers]
            .sort(
              (a, b) =>
                b.bestWpm - a.bestWpm ||
                a.updatedAt.getTime() - b.updatedAt.getTime()
            )
            .slice(0, take);
        },
        async findUnique({ where }) {
          const hit = tiedUsers.find(
            (r) => r.userId === where.userId_mode_modeValue.userId
          );
          return hit
            ? {
                bestWpm: hit.bestWpm,
                updatedAt: hit.updatedAt,
                result: { accuracy: hit.result.accuracy },
              }
            : null;
        },
        async count({ where }) {
          return tiedUsers.filter((r) =>
            where.OR
              ? where.OR.some((branch) =>
                  "updatedAt" in branch && typeof branch.bestWpm === "number"
                    ? r.bestWpm === branch.bestWpm &&
                      r.updatedAt.getTime() < branch.updatedAt.lt.getTime()
                    : "bestWpm" in branch && typeof branch.bestWpm === "object"
                    ? r.bestWpm > branch.bestWpm.gt
                    : false
                )
              : false
          ).length;
        },
      },
      testResult: {
        async findMany() {
          throw new Error("Should not call Prisma JS distinct when $queryRaw exists");
        },
        async findFirst() {
          return { wpm: 95, accuracy: 96, createdAt: today };
        },
      },
    };

    // Tied user #52 outside Top 50 gets exact tied rank 52 (not #1!)
    const tiedAllTime = await getLeaderboardData(sqlMockDb, "all-time-15s", "u_52", today);
    assert.equal(tiedAllTime.currentUserRank?.inTop50, false);
    assert.equal(tiedAllTime.currentUserRank?.rank, 52);

    // Daily Top 50 calls SQL DISTINCT ON with is_ranked_eligible filter and computes outside-Top-50 rank #61 cleanly
    const sqlDaily = await getLeaderboardData(sqlMockDb, "daily-top-50", "u_99", today);
    assert.ok(capturedDailySql.includes("DISTINCT ON"));
    assert.ok(capturedDailySql.includes("is_ranked_eligible"));
    assert.equal(sqlDaily.entries[0].wpm, 175);
    assert.equal(sqlDaily.currentUserRank?.rank, 61);
  });

  it("filters leaderboards safely by language/code set with fallback for invalid params", async () => {
    assert.equal(isValidLeaderboardLanguage("all"), true);
    assert.equal(isValidLeaderboardLanguage("python"), true);
    assert.equal(isValidLeaderboardLanguage("javascript"), true);
    assert.equal(isValidLeaderboardLanguage("sql"), true);
    assert.equal(isValidLeaderboardLanguage("english_1k"), true);
    assert.equal(isValidLeaderboardLanguage("bogus"), false);

    const today = new Date("2026-12-01T10:00:00.000Z");
    assert.equal(
      getLeaderboardCacheKey("all-time-15s", today, "all"),
      "lb:all-time-15s"
    );
    assert.equal(
      getLeaderboardCacheKey("all-time-15s", today, "python"),
      "lb:all-time-15s:python"
    );
    assert.equal(
      getLeaderboardCacheKey("all-time-30s", today, "all"),
      "lb:all-time-30s"
    );
    assert.equal(
      getLeaderboardCacheKey("all-time-30s", today, "python"),
      "lb:all-time-30s:python"
    );
    assert.equal(
      getLeaderboardCacheKey("daily-top-50", today, "sql"),
      "lb:daily-top-50:sql:2026-12-01"
    );

    await invalidateAllLeaderboards(today);

    const testRows = [
      {
        userId: "u_py",
        mode: "time",
        modeValue: "15",
        language: "python+punct",
        wpm: 92,
        rawWpm: 96,
        accuracy: 98,
        consistency: 91,
        isRankedEligible: true,
        createdAt: new Date(today.getTime() + 1000),
        user: { id: "u_py", username: "pydev", avatarUrl: null },
      },
      {
        userId: "u_py30",
        mode: "time",
        modeValue: "30",
        language: "python",
        wpm: 104,
        rawWpm: 108,
        accuracy: 97,
        consistency: 93,
        isRankedEligible: true,
        createdAt: new Date(today.getTime() + 1500),
        user: { id: "u_py30", username: "py30dev", avatarUrl: null },
      },
      {
        userId: "u_eng",
        mode: "time",
        modeValue: "15",
        language: "english_200",
        wpm: 145,
        rawWpm: 150,
        accuracy: 99,
        consistency: 94,
        isRankedEligible: true,
        createdAt: new Date(today.getTime() + 2000),
        user: { id: "u_eng", username: "fasteng", avatarUrl: null },
      },
    ];

    const langDb: LeaderboardDatabaseClient = {
      personalBest: {
        async findMany() {
          return [];
        },
        async findUnique() {
          return null;
        },
        async count() {
          return 0;
        },
      },
      testResult: {
        async findMany({ where, distinct, take }) {
          let filtered = testRows.filter(
            (r) =>
              (!where.createdAt || r.createdAt >= where.createdAt.gte) &&
              (where.isRankedEligible === undefined ||
                r.isRankedEligible === where.isRankedEligible) &&
              (!where.mode ||
                (typeof where.mode === "string"
                  ? r.mode === where.mode
                  : where.mode.in.includes(r.mode))) &&
              (!where.modeValue || r.modeValue === where.modeValue) &&
              (!where.language || where.language.in.includes(r.language))
          );
          filtered.sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy);
          if (distinct?.includes("userId")) {
            const seen = new Set<string>();
            filtered = filtered.filter((r) => {
              if (seen.has(r.userId)) return false;
              seen.add(r.userId);
              return true;
            });
          }
          return take !== undefined ? filtered.slice(0, take) : filtered;
        },
        async findFirst({ where }) {
          const filtered = testRows.filter(
            (r) =>
              r.userId === where.userId &&
              (!where.createdAt || r.createdAt >= where.createdAt.gte) &&
              (!where.modeValue || r.modeValue === where.modeValue) &&
              (!where.language || where.language.in.includes(r.language))
          );
          return filtered[0]
            ? {
                wpm: filtered[0].wpm,
                accuracy: filtered[0].accuracy,
                createdAt: filtered[0].createdAt,
              }
            : null;
        },
      },
    };

    const python15s = await getLeaderboardData(
      langDb,
      "all-time-15s",
      "u_py",
      today,
      "python"
    );
    assert.equal(python15s.languageFilter, "python");
    assert.equal(python15s.entries.length, 1);
    assert.equal(python15s.entries[0].username, "pydev");
    assert.equal(python15s.entries[0].language, "python+punct");
    assert.equal(python15s.currentUserRank?.rank, 1);

    const python30s = await getLeaderboardData(
      langDb,
      "all-time-30s",
      "u_py30",
      today,
      "python"
    );
    assert.equal(python30s.tab, "all-time-30s");
    assert.equal(python30s.languageFilter, "python");
    assert.equal(python30s.entries.length, 1);
    assert.equal(python30s.entries[0].username, "py30dev");
    assert.equal(python30s.entries[0].modeValue, "30");
    assert.equal(python30s.currentUserRank?.rank, 1);

    const invalidFallback = await getLeaderboardData(
      langDb,
      "daily-top-50",
      null,
      today,
      "invalid-set" as unknown as "all"
    );
    assert.equal(invalidFallback.languageFilter, "all");
    assert.equal(invalidFallback.entries.length, 3);
  });

  it("renders All-Time 30s tab, metadata, cache badge, and API URLs in LeaderboardsView UI", async () => {
    assert.equal(
      leaderboardMeta.buildLeaderboardRequestUrl("all-time-30s", "python", false),
      "/api/leaderboards?tab=all-time-30s&lang=python&public=1"
    );
    assert.equal(
      leaderboardMeta.buildLeaderboardRequestUrl("all-time-30s", "all", true),
      "/api/leaderboards?tab=all-time-30s"
    );

    const cjsRequire = createRequire(import.meta.url);
    const ts = cjsRequire("typescript") as typeof import("typescript");
    const React = cjsRequire("react") as typeof import("react");
    const { renderToStaticMarkup } = cjsRequire(
      "react-dom/server"
    ) as typeof import("react-dom/server");

    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/LeaderboardsView.tsx"
    );
    const sourceText = fs.readFileSync(sourcePath, "utf8");
    const transpiled = ts.transpileModule(sourceText, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });

    const moduleObj: { exports: Record<string, unknown> } = { exports: {} };
    const customRequire = (specifier: string) => {
      if (specifier === "react") return React;
      if (specifier === "react/jsx-runtime") {
        return cjsRequire("react/jsx-runtime");
      }
      if (specifier === "next/link") {
        return {
          __esModule: true,
          default: ({
            href,
            children,
            className,
          }: {
            href: string;
            children?: import("react").ReactNode;
            className?: string;
          }) => React.createElement("a", { href, className }, children),
        };
      }
      if (specifier === "@/lib/leaderboard-meta") return leaderboardMeta;
      if (specifier === "./ThemeProvider") {
        return { useTheme: () => ({ syncAccountBestWpm: () => {} }) };
      }
      if (specifier === "./ThemeSwitcher") {
        return { ThemeSwitcher: () => null };
      }
      if (specifier === "./UserAvatar") {
        return {
          UserAvatar: ({ username }: { username: string }) =>
            React.createElement("span", null, username),
        };
      }
      return cjsRequire(specifier);
    };

    const runner = new Function(
      "exports",
      "require",
      "module",
      transpiled.outputText
    );
    runner(moduleObj.exports, customRequire, moduleObj);

    const LeaderboardsView = moduleObj.exports.LeaderboardsView as React.ComponentType<{
      initialData: leaderboardMeta.LeaderboardPayload;
      isSignedIn: boolean;
      databaseConfigured: boolean;
      userBestWpm?: number;
    }>;

    const html = renderToStaticMarkup(
      React.createElement(LeaderboardsView, {
        isSignedIn: true,
        databaseConfigured: true,
        userBestWpm: 128,
        initialData: {
          tab: "all-time-30s",
          languageFilter: "all",
          cacheSource: "db",
          generatedAt: "2026-12-14T10:00:00.000Z",
          currentUserRank: {
            rank: 1,
            wpm: 128,
            accuracy: 98,
            inTop50: true,
          },
          entries: [
            {
              rank: 1,
              userId: "u_30",
              username: "sprint_30s",
              avatarUrl: null,
              wpm: 128,
              rawWpm: 132,
              accuracy: 98,
              consistency: 93,
              mode: "time",
              modeValue: "30",
              language: "english_200",
              recordedAt: "2026-12-14T10:00:00.000Z",
              isCurrentUser: true,
            },
          ],
        },
      })
    );

    assert.match(html, /<button[^>]*aria-selected="false"[^>]*data-testid="lb-tab-all-time-15s"/);
    assert.match(html, /<button[^>]*aria-selected="true"[^>]*data-testid="lb-tab-all-time-30s"/);
    assert.match(html, /<button[^>]*aria-selected="false"[^>]*data-testid="lb-tab-all-time-60s"/);
    assert.match(html, /<button[^>]*aria-selected="false"[^>]*data-testid="lb-tab-daily-top-50"/);
    assert.match(html, /All-Time 30s/);
    assert.match(html, /Highest verified 30-second personal bests/);
    assert.match(html, /cache:\s*db/);
    assert.match(html, /sprint_30s/);
    assert.match(html, />you</);
  });
});
