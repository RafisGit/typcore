import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { summarizeKeystrokeTimings } from "../anti-cheat.ts";
import {
  buildPersonalBestsGrid,
  computeIsRankedEligible,
  getLanguageLabelForConfig,
  getModeValueForConfig,
  getUserProfileDashboard,
  isAllowedModeAndValue,
  saveTestResultInTransaction,
  saveTestResultWithPersonalBest,
  validateSaveResultPayload,
  type ProfileDatabaseClient,
  type ResultsDatabaseClient,
  type StoredPersonalBestRecord,
  type StoredTestResultRecord,
} from "../results-service.ts";
import { hashTestToken, issueSignedTestSessionToken } from "../test-session.ts";
import { computeWordStreamHash } from "../word-hash.ts";

function makeValidTimingSummary(elapsedMs = 30_000, keystrokeCount = 240) {
  return summarizeKeystrokeTimings(
    [115, 148, 96, 172, 128, 139, 111, 162, 102, 135, 122],
    [62, 74, 59, 81, 68, 72, 65, 77, 60, 71, 67],
    elapsedMs,
    keystrokeCount
  );
}

function makeTelemetry(seconds: number, wpm: number) {
  return Array.from({ length: seconds }, (_, i) => ({
    second: i + 1,
    wpm,
    rawWpm: wpm + 4,
    errorsCount: i === 2 ? 1 : 0,
  }));
}

function makeSignedPayload(overrides: Record<string, unknown> = {}) {
  const mode = (overrides.mode as string | undefined) ?? "time";
  const modeValue = (overrides.modeValue as string | undefined) ?? "30";
  const language =
    (overrides.language as string | undefined) ?? "english_200";
  const wordStreamHash = computeWordStreamHash(["the", "quick", "brown", "fox"]);
  const { testToken } = issueSignedTestSessionToken({
    userId: "user_1",
    mode,
    modeValue,
    language,
    wordStreamHash,
  });

  return {
    testToken,
    wordStreamHash,
    mode,
    modeValue,
    language,
    wpm: 88,
    rawWpm: 94,
    accuracy: 97,
    consistency: 100,
    completedWords: 45,
    correctSpaces: 44,
    correctKeystrokes: 228,
    telemetry: makeTelemetry(30, 88),
    charStats: { correct: 176, incorrect: 4, extra: 1, missed: 2 },
    timingSummary: makeValidTimingSummary(30_000, 235),
    ...overrides,
  };
}

function createInMemoryResultsDb(): {
  results: StoredTestResultRecord[];
  pbs: StoredPersonalBestRecord[];
  resultsClient: ResultsDatabaseClient;
  profileClient: ProfileDatabaseClient;
} {
  const results: StoredTestResultRecord[] = [];
  const pbs: StoredPersonalBestRecord[] = [];
  const consumedTokens = new Set<string>();
  let seq = 0;

  const userRecord = {
    id: "user_1",
    username: "speedtypist",
    email: "typist@example.com",
    avatarUrl: "https://example.com/avatar.png",
    createdAt: new Date("2026-11-01T10:00:00Z"),
  };

  const resultsClient: ResultsDatabaseClient = {
    async $transaction(fn) {
      return fn({
        consumedTestToken: {
          async create({ data }) {
            if (consumedTokens.has(data.tokenHash)) {
              throw new Error("Duplicate consumed token");
            }
            consumedTokens.add(data.tokenHash);
            return data;
          },
        },
        testResult: {
          async create({ data }) {
            seq += 1;
            const rec: StoredTestResultRecord = {
              id: `res_${seq}`,
              userId: data.userId,
              mode: data.mode,
              modeValue: data.modeValue,
              language: data.language,
              wpm: data.wpm,
              rawWpm: data.rawWpm,
              accuracy: data.accuracy,
              consistency: data.consistency,
              charStatsJson: data.charStatsJson,
              isRankedEligible: data.isRankedEligible,
              createdAt: new Date(Date.UTC(2026, 10, 20, 12, seq)),
            };
            results.push(rec);
            return rec;
          },
        },
        personalBest: {
          async findUnique({ where }) {
            const { userId, mode, modeValue } = where.userId_mode_modeValue;
            const found = pbs.find(
              (p) =>
                p.userId === userId &&
                p.mode === mode &&
                p.modeValue === modeValue
            );
            return found ? { ...found } : null;
          },
          async upsert({ where, create, update }) {
            const { userId, mode, modeValue } = where.userId_mode_modeValue;
            const existing = pbs.find(
              (p) =>
                p.userId === userId &&
                p.mode === mode &&
                p.modeValue === modeValue
            );
            if (existing) {
              existing.bestWpm = update.bestWpm;
              existing.bestAccuracy = update.bestAccuracy;
              existing.resultId = update.resultId;
              existing.updatedAt = new Date();
              return { ...existing };
            }
            const created: StoredPersonalBestRecord = {
              id: `pb_${pbs.length + 1}`,
              userId: create.userId,
              mode: create.mode,
              modeValue: create.modeValue,
              bestWpm: create.bestWpm,
              bestAccuracy: create.bestAccuracy,
              resultId: create.resultId,
              updatedAt: new Date(),
            };
            pbs.push(created);
            return { ...created };
          },
          async atomicUpsertIfHigher({
            userId,
            mode,
            modeValue,
            bestWpm,
            bestAccuracy,
            resultId,
          }) {
            const existing = pbs.find(
              (p) =>
                p.userId === userId &&
                p.mode === mode &&
                p.modeValue === modeValue
            );
            const previousBestWpm = existing ? existing.bestWpm : null;
            if (!existing) {
              const created: StoredPersonalBestRecord = {
                id: `pb_${pbs.length + 1}`,
                userId,
                mode,
                modeValue,
                bestWpm,
                bestAccuracy,
                resultId,
                updatedAt: new Date(),
              };
              pbs.push(created);
              return {
                personalBest: { ...created },
                isNewPersonalBest: true,
                previousBestWpm,
              };
            }
            if (bestWpm > existing.bestWpm) {
              existing.bestWpm = bestWpm;
              existing.bestAccuracy = bestAccuracy;
              existing.resultId = resultId;
              existing.updatedAt = new Date();
              return {
                personalBest: { ...existing },
                isNewPersonalBest: true,
                previousBestWpm,
              };
            }
            return {
              personalBest: { ...existing },
              isNewPersonalBest: false,
              previousBestWpm,
            };
          },
        },
      });
    },
  };

  const profileClient: ProfileDatabaseClient = {
    user: {
      async findUnique({ where }) {
        return where.id === userRecord.id ? userRecord : null;
      },
    },
    testResult: {
      async count({ where }) {
        return results.filter((r) => r.userId === where.userId).length;
      },
      async aggregate({ where }) {
        const rows = results.filter((r) => r.userId === where.userId);
        if (rows.length === 0) {
          return {
            _avg: { wpm: null, rawWpm: null, accuracy: null, consistency: null },
            _max: { wpm: null },
          };
        }
        const sum = (pick: (r: StoredTestResultRecord) => number) =>
          rows.reduce((acc, r) => acc + pick(r), 0) / rows.length;
        return {
          _avg: {
            wpm: sum((r) => r.wpm),
            rawWpm: sum((r) => r.rawWpm),
            accuracy: sum((r) => r.accuracy),
            consistency: sum((r) => r.consistency),
          },
          _max: { wpm: Math.max(...rows.map((r) => r.wpm)) },
        };
      },
      async findMany({ where, orderBy, skip = 0, take }) {
        const filtered = results
          .filter((r) => r.userId === where.userId)
          .sort((a, b) =>
            orderBy.createdAt === "desc"
              ? b.createdAt.getTime() - a.createdAt.getTime()
              : a.createdAt.getTime() - b.createdAt.getTime()
          );
        return take !== undefined
          ? filtered.slice(skip, skip + take)
          : filtered.slice(skip);
      },
    },
    personalBest: {
      async findMany({ where }) {
        return pbs
          .filter((p) => p.userId === where.userId)
          .map((p) => {
            const linked = results.find((r) => r.id === p.resultId) ?? null;
            return {
              ...p,
              result: linked
                ? { accuracy: linked.accuracy, consistency: linked.consistency }
                : null,
            };
          });
      },
    },
  };

  return { results, pbs, resultsClient, profileClient };
}

describe("Phase 4 results validation & helpers", () => {
  it("validates valid and invalid POST /api/results payloads including allowlists", () => {
    const valid = validateSaveResultPayload(makeSignedPayload());
    assert.equal(valid.ok, true);

    const missingTiming = validateSaveResultPayload(
      makeSignedPayload({ timingSummary: undefined })
    );
    assert.equal(missingTiming.ok, false);

    const missingToken = validateSaveResultPayload(
      makeSignedPayload({ testToken: undefined })
    );
    assert.equal(missingToken.ok, false);

    const unsupportedTimedDuration = validateSaveResultPayload(
      makeSignedPayload({ mode: "time", modeValue: "1" })
    );
    assert.equal(unsupportedTimedDuration.ok, false);

    const unsupportedWordCount = validateSaveResultPayload(
      makeSignedPayload({ mode: "words", modeValue: "1" })
    );
    assert.equal(unsupportedWordCount.ok, false);

    const badLanguage = validateSaveResultPayload(
      makeSignedPayload({ language: "arbitrary_fake_lang" })
    );
    assert.equal(badLanguage.ok, false);

    assert.equal(isAllowedModeAndValue("time", "15", "english_200"), true);
    assert.equal(isAllowedModeAndValue("time", "15", "english_1k+punct"), true);
    assert.equal(isAllowedModeAndValue("time", "30", "python"), true);
    assert.equal(isAllowedModeAndValue("words", "25", "javascript+num"), true);
    assert.equal(isAllowedModeAndValue("time", "60", "sql+punct+num"), true);
    assert.equal(isAllowedModeAndValue("time", "15", "rust_invalid"), false);
    assert.equal(isAllowedModeAndValue("time", "2", "english_200"), false);
    assert.equal(isAllowedModeAndValue("words", "10", "english_200+punct"), true);
    assert.equal(isAllowedModeAndValue("quote", "short", "quote"), true);
    assert.equal(isAllowedModeAndValue("quote", "short", "english_200"), false);

    const badWpm = validateSaveResultPayload(makeSignedPayload({ wpm: -5 }));
    assert.equal(badWpm.ok, false);

    const badMode = validateSaveResultPayload(
      makeSignedPayload({ mode: "invalid" })
    );
    assert.equal(badMode.ok, false);
  });

  it("derives modeValue and language label consistently from TestConfig", () => {
    assert.equal(
      getModeValueForConfig({
        mode: "time",
        timeSeconds: 30,
        wordCount: 25,
        punctuation: false,
        numbers: false,
        quoteLength: "all",
      }),
      "30"
    );
    assert.equal(
      getLanguageLabelForConfig({
        mode: "words",
        timeSeconds: 30,
        wordCount: 25,
        punctuation: true,
        numbers: true,
        quoteLength: "all",
      }),
      "english_200+punct+num"
    );
    assert.equal(
      getLanguageLabelForConfig({
        mode: "time",
        timeSeconds: 15,
        wordCount: 25,
        punctuation: true,
        numbers: false,
        quoteLength: "all",
        language: "python",
      }),
      "python+punct"
    );
    assert.equal(
      getLanguageLabelForConfig({
        mode: "words",
        timeSeconds: 30,
        wordCount: 50,
        punctuation: false,
        numbers: true,
        quoteLength: "all",
        language: "sql",
      }),
      "sql+num"
    );
  });
});

describe("Phase 4 transactional personal bests & profile dashboard", () => {
  it("creates, preserves, and updates personal bests atomically in transaction", async () => {
    const { results, pbs, resultsClient } = createInMemoryResultsDb();

    const first = await saveTestResultWithPersonalBest(
      resultsClient,
      "user_1",
      {
        mode: "time",
        modeValue: "30",
        language: "english_200",
        wpm: 72,
        rawWpm: 76,
        accuracy: 96,
        consistency: 84,
        charStats: { correct: 180, incorrect: 4, extra: 0, missed: 2 },
      },
      { tokenHash: hashTestToken("jti_first"), expiresAt: new Date(Date.now() + 60_000) }
    );
    assert.equal(first.isNewPersonalBest, true);
    assert.equal(first.previousBestWpm, null);
    assert.equal(first.personalBest.bestWpm, 72);
    assert.equal(first.personalBest.bestAccuracy, 96);
    assert.equal(computeIsRankedEligible("time", 25, 15_000), true);
    assert.equal(computeIsRankedEligible("quote", 80, 15_000), false);
    assert.equal(computeIsRankedEligible("words", 12, 5_000), false);

    await assert.rejects(() =>
      saveTestResultWithPersonalBest(
        resultsClient,
        "user_1",
        {
          mode: "time",
          modeValue: "30",
          language: "english_200",
          wpm: 72,
          rawWpm: 76,
          accuracy: 96,
          consistency: 84,
          charStats: { correct: 180, incorrect: 4, extra: 0, missed: 2 },
        },
        { tokenHash: hashTestToken("jti_first"), expiresAt: new Date(Date.now() + 60_000) }
      )
    );

    const lower = await saveTestResultWithPersonalBest(resultsClient, "user_1", {
      mode: "time",
      modeValue: "30",
      language: "english_200",
      wpm: 65,
      rawWpm: 70,
      accuracy: 94,
      consistency: 80,
      charStats: { correct: 162, incorrect: 6, extra: 1, missed: 0 },
    });
    assert.equal(lower.isNewPersonalBest, false);
    assert.equal(lower.personalBest.bestWpm, 72);
    assert.equal(lower.personalBest.resultId, first.result.id);

    const higher = await saveTestResultWithPersonalBest(resultsClient, "user_1", {
      mode: "time",
      modeValue: "30",
      language: "english_200",
      wpm: 91,
      rawWpm: 95,
      accuracy: 98,
      consistency: 89,
      charStats: { correct: 228, incorrect: 2, extra: 0, missed: 0 },
    });
    assert.equal(higher.isNewPersonalBest, true);
    assert.equal(higher.previousBestWpm, 72);
    assert.equal(higher.personalBest.bestWpm, 91);
    assert.equal(higher.personalBest.resultId, higher.result.id);

    assert.equal(results.length, 3);
    assert.equal(pbs.length, 1);
  });

  it("aggregates 6-slot PB grid, averages, progression, and paginated history", async () => {
    const { resultsClient, profileClient } = createInMemoryResultsDb();

    await saveTestResultWithPersonalBest(resultsClient, "user_1", {
      mode: "time",
      modeValue: "15",
      language: "english_200",
      wpm: 80,
      rawWpm: 85,
      accuracy: 95,
      consistency: 82,
      charStats: { correct: 100, incorrect: 2, extra: 0, missed: 0 },
    });
    await saveTestResultWithPersonalBest(resultsClient, "user_1", {
      mode: "words",
      modeValue: "25",
      language: "english_200",
      wpm: 100,
      rawWpm: 104,
      accuracy: 99,
      consistency: 92,
      charStats: { correct: 125, incorrect: 1, extra: 0, missed: 0 },
    });
    await saveTestResultWithPersonalBest(resultsClient, "user_1", {
      mode: "time",
      modeValue: "30",
      language: "english_200",
      wpm: 90,
      rawWpm: 93,
      accuracy: 97,
      consistency: 88,
      charStats: { correct: 225, incorrect: 3, extra: 0, missed: 1 },
    });

    const page1 = await getUserProfileDashboard(profileClient, "user_1", {
      page: 1,
      pageSize: 2,
    });
    assert.ok(page1);
    assert.equal(page1.stats.totalTests, 3);
    assert.equal(page1.stats.averageWpm, 90);
    assert.equal(page1.stats.bestOverallWpm, 100);
    assert.equal(page1.stats.averageAccuracy, 97);
    assert.equal(page1.personalBestsGrid.length, 6);
    assert.equal(page1.personalBestsGrid.find((s) => s.key === "15s")?.bestWpm, 80);
    assert.equal(page1.personalBestsGrid.find((s) => s.key === "25w")?.bestWpm, 100);
    assert.equal(page1.personalBestsGrid.find((s) => s.key === "50w")?.bestWpm, null);
    assert.equal(page1.recentHistory.items.length, 2);
    assert.equal(page1.recentHistory.totalPages, 2);
    assert.equal(page1.historyProgression.length, 3);
    assert.equal(page1.historyProgression[0].wpm, 80);

    const page2 = await getUserProfileDashboard(profileClient, "user_1", {
      page: 2,
      pageSize: 2,
    });
    assert.ok(page2);
    assert.equal(page2.recentHistory.items.length, 1);
    assert.equal(page2.recentHistory.items[0].wpm, 80);

    const gridOnly = buildPersonalBestsGrid([]);
    assert.deepEqual(
      gridOnly.map((s) => s.key),
      ["15s", "30s", "60s", "10w", "25w", "50w"]
    );
  });

  it("never downgrades higher personal bests on concurrent submissions or SQL $queryRaw path", async () => {
    const { pbs, resultsClient } = createInMemoryResultsDb();

    await saveTestResultWithPersonalBest(resultsClient, "user_1", {
      mode: "time",
      modeValue: "15",
      language: "english_200",
      wpm: 80,
      rawWpm: 85,
      accuracy: 96,
      consistency: 85,
      charStats: { correct: 100, incorrect: 1, extra: 0, missed: 0 },
    });

    // Fire 115 WPM and 95 WPM concurrently; atomic helper guarantees 115 stays best
    await Promise.all([
      saveTestResultWithPersonalBest(resultsClient, "user_1", {
        mode: "time",
        modeValue: "15",
        language: "english_200",
        wpm: 115,
        rawWpm: 120,
        accuracy: 98,
        consistency: 90,
        charStats: { correct: 140, incorrect: 1, extra: 0, missed: 0 },
      }),
      saveTestResultWithPersonalBest(resultsClient, "user_1", {
        mode: "time",
        modeValue: "15",
        language: "english_200",
        wpm: 95,
        rawWpm: 100,
        accuracy: 97,
        consistency: 88,
        charStats: { correct: 118, incorrect: 1, extra: 0, missed: 0 },
      }),
    ]);

    assert.equal(pbs.length, 1);
    assert.equal(pbs[0].bestWpm, 115);

    // Exercise PostgreSQL $queryRaw atomic CTE path explicitly
    let capturedSql = "";
    const storedPb: StoredPersonalBestRecord = {
      id: "pb_sql_1",
      userId: "user_1",
      mode: "time",
      modeValue: "60",
      bestWpm: 120,
      resultId: "res_sql_high",
      updatedAt: new Date(),
    };
    const sqlTxOutcome = await saveTestResultInTransaction(
      {
        async $queryRaw<T = unknown>(query: TemplateStringsArray) {
          capturedSql = query.join("?");
          return [{ previous_best_wpm: 120, is_new_pb: false }] as T;
        },
        testResult: {
          async create({ data }) {
            return {
              id: "res_sql_low",
              userId: data.userId,
              mode: data.mode,
              modeValue: data.modeValue,
              language: data.language,
              wpm: data.wpm,
              rawWpm: data.rawWpm,
              accuracy: data.accuracy,
              consistency: data.consistency,
              charStatsJson: data.charStatsJson,
              createdAt: new Date(),
            };
          },
        },
        personalBest: {
          async findUnique() {
            return storedPb;
          },
          async upsert() {
            throw new Error("Should not call non-atomic upsert when $queryRaw exists");
          },
        },
      },
      "user_1",
      {
        mode: "time",
        modeValue: "60",
        language: "english_200",
        wpm: 90,
        rawWpm: 94,
        accuracy: 96,
        consistency: 85,
        charStats: { correct: 450, incorrect: 4, extra: 0, missed: 0 },
      }
    );

    assert.ok(capturedSql.includes("ON CONFLICT"));
    assert.ok(capturedSql.includes('"best_accuracy"'));
    assert.ok(capturedSql.includes('WHERE "personal_bests"."best_wpm" < EXCLUDED."best_wpm"'));
    assert.equal(sqlTxOutcome.isNewPersonalBest, false);
    assert.equal(sqlTxOutcome.previousBestWpm, 120);
    assert.equal(sqlTxOutcome.personalBest.bestWpm, 120);

    // Concurrent first-insert under READ COMMITTED where existing CTE was empty
    // before the faster concurrent transaction committed bestWpm=120
    const raceOutcome = await saveTestResultInTransaction(
      {
        async $queryRaw<T = unknown>() {
          return [{ previous_best_wpm: null, is_new_pb: false }] as T;
        },
        testResult: {
          async create({ data }) {
            return {
              id: "res_sql_race_low",
              userId: data.userId,
              mode: data.mode,
              modeValue: data.modeValue,
              language: data.language,
              wpm: data.wpm,
              rawWpm: data.rawWpm,
              accuracy: data.accuracy,
              consistency: data.consistency,
              charStatsJson: data.charStatsJson,
              createdAt: new Date(),
            };
          },
        },
        personalBest: {
          async findUnique() {
            return storedPb;
          },
          async upsert() {
            throw new Error("Should not call non-atomic upsert when $queryRaw exists");
          },
        },
      },
      "user_1",
      {
        mode: "time",
        modeValue: "60",
        language: "english_200",
        wpm: 95,
        rawWpm: 99,
        accuracy: 97,
        consistency: 86,
        charStats: { correct: 475, incorrect: 3, extra: 0, missed: 0 },
      }
    );
    assert.equal(raceOutcome.isNewPersonalBest, false);
    assert.equal(raceOutcome.previousBestWpm, 120);
    assert.equal(raceOutcome.personalBest.bestWpm, 120);
  });
});
