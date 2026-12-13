import {
  MIN_RANKED_DURATION_MS,
  MIN_RANKED_KEYSTROKES,
  type KeystrokeTimingSummary,
} from "./anti-cheat.ts";
import type {
  CharacterBreakdown,
  TelemetrySnapshot,
  TestConfig,
} from "./typing-engine.ts";

export type PersistedMode = "time" | "words" | "quote" | "custom";

export interface SaveResultPayload {
  testToken: string;
  wordStreamHash: string;
  mode: PersistedMode;
  modeValue: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  completedWords: number;
  correctSpaces: number;
  correctKeystrokes: number;
  telemetry: TelemetrySnapshot[];
  charStats: CharacterBreakdown;
  timingSummary: KeystrokeTimingSummary;
}

export interface PersistResultValues {
  mode: PersistedMode;
  modeValue: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  charStats: CharacterBreakdown;
  isRankedEligible?: boolean;
}

export interface StoredTestResultRecord {
  id: string;
  userId: string;
  mode: string;
  modeValue: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  charStatsJson: unknown;
  isRankedEligible?: boolean;
  createdAt: Date;
}

export interface StoredPersonalBestRecord {
  id: string;
  userId: string;
  mode: string;
  modeValue: string;
  bestWpm: number;
  bestAccuracy?: number;
  resultId: string;
  updatedAt: Date;
}

export interface PersonalBestGridSlot {
  key: "15s" | "30s" | "60s" | "10w" | "25w" | "50w";
  label: string;
  mode: "time" | "words";
  modeValue: "15" | "30" | "60" | "10" | "25" | "50";
  bestWpm: number | null;
  accuracy: number | null;
  consistency: number | null;
  updatedAt: string | null;
}

export const PB_GRID_SPECS: ReadonlyArray<{
  key: PersonalBestGridSlot["key"];
  label: string;
  mode: "time" | "words";
  modeValue: "15" | "30" | "60" | "10" | "25" | "50";
}> = [
  { key: "15s", label: "15s", mode: "time", modeValue: "15" },
  { key: "30s", label: "30s", mode: "time", modeValue: "30" },
  { key: "60s", label: "60s", mode: "time", modeValue: "60" },
  { key: "10w", label: "10 words", mode: "words", modeValue: "10" },
  { key: "25w", label: "25 words", mode: "words", modeValue: "25" },
  { key: "50w", label: "50 words", mode: "words", modeValue: "50" },
];

export interface ProfileHistoryItem {
  id: string;
  mode: string;
  modeValue: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  charStats: CharacterBreakdown;
  createdAt: string;
}

export interface ProfileProgressionPoint {
  index: number;
  dateLabel: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  modeLabel: string;
}

export interface ProfileDashboardData {
  user: {
    id: string;
    username: string;
    email: string | null;
    avatarUrl: string | null;
    createdAt: string;
  };
  stats: {
    totalTests: number;
    averageWpm: number;
    averageRawWpm: number;
    averageAccuracy: number;
    averageConsistency: number;
    bestOverallWpm: number;
  };
  personalBestsGrid: PersonalBestGridSlot[];
  historyProgression: ProfileProgressionPoint[];
  recentHistory: {
    items: ProfileHistoryItem[];
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}

const VALID_MODES = new Set<string>(["time", "words", "quote", "custom"]);

const ALLOWED_MODE_VALUES: Record<PersistedMode, ReadonlySet<string>> = {
  time: new Set(["15", "30", "60"]),
  words: new Set(["10", "25", "50"]),
  quote: new Set(["all", "short", "medium", "long"]),
  custom: new Set(["custom"]),
};

const ALLOWED_STANDARD_LANGUAGES = new Set([
  "english_200",
  "english_200+punct",
  "english_200+num",
  "english_200+punct+num",
]);

export function computeIsRankedEligible(
  mode: string,
  keystrokeCount: number,
  elapsedMs: number
): boolean {
  return (
    (mode === "time" || mode === "words") &&
    keystrokeCount >= MIN_RANKED_KEYSTROKES &&
    elapsedMs >= MIN_RANKED_DURATION_MS
  );
}

export function isAllowedModeAndValue(
  mode: string,
  modeValue: string,
  language: string
): mode is PersistedMode {
  if (!VALID_MODES.has(mode)) return false;
  const typedMode = mode as PersistedMode;
  if (!ALLOWED_MODE_VALUES[typedMode].has(modeValue)) return false;

  if (typedMode === "quote") return language === "quote";
  if (typedMode === "custom") return language === "custom";
  return ALLOWED_STANDARD_LANGUAGES.has(language);
}

function isNonNegativeInt(value: unknown, max = 100_000): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= max
  );
}

export function getModeValueForConfig(config: TestConfig): string {
  if (config.mode === "time") return String(config.timeSeconds);
  if (config.mode === "words") return String(config.wordCount);
  if (config.mode === "quote") return config.quoteLength;
  return "custom";
}

export function getLanguageLabelForConfig(config: TestConfig): string {
  if (config.mode === "quote") return "quote";
  if (config.mode === "custom") return "custom";
  const parts = ["english_200"];
  if (config.punctuation) parts.push("punct");
  if (config.numbers) parts.push("num");
  return parts.join("+");
}

function isFiniteNumber(value: unknown, min = 0, max = 10_000_000): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

export function validateSaveResultPayload(
  raw: unknown
): { ok: true; data: SaveResultPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid request payload." };
  }

  const body = raw as Record<string, unknown>;
  const mode = body.mode;
  const modeValue =
    typeof body.modeValue === "string" ? body.modeValue.trim() : "";
  const language =
    typeof body.language === "string" ? body.language.trim() : "";

  if (typeof mode !== "string" || !VALID_MODES.has(mode)) {
    return { ok: false, error: "Invalid test mode." };
  }

  if (!ALLOWED_MODE_VALUES[mode as PersistedMode].has(modeValue)) {
    return { ok: false, error: "Unsupported modeValue for selected mode." };
  }

  if (!isAllowedModeAndValue(mode, modeValue, language)) {
    return { ok: false, error: "Invalid language label for selected mode." };
  }

  if (
    typeof body.testToken !== "string" ||
    body.testToken.trim().length < 20 ||
    body.testToken.length > 2048
  ) {
    return { ok: false, error: "Missing or invalid test session token." };
  }

  if (
    typeof body.wordStreamHash !== "string" ||
    !/^[a-f0-9]{16,128}$/.test(body.wordStreamHash)
  ) {
    return { ok: false, error: "Missing or invalid wordStreamHash." };
  }

  if (!isNonNegativeInt(body.wpm, 400)) {
    return { ok: false, error: "Invalid wpm value." };
  }
  if (!isNonNegativeInt(body.rawWpm, 500)) {
    return { ok: false, error: "Invalid rawWpm value." };
  }
  if (!isNonNegativeInt(body.accuracy, 100)) {
    return { ok: false, error: "Invalid accuracy value." };
  }
  if (!isNonNegativeInt(body.consistency, 100)) {
    return { ok: false, error: "Invalid consistency value." };
  }
  if (!isNonNegativeInt(body.completedWords, 50_000)) {
    return { ok: false, error: "Invalid or missing completedWords value." };
  }
  if (!isNonNegativeInt(body.correctSpaces, 50_000)) {
    return { ok: false, error: "Invalid or missing correctSpaces value." };
  }
  if (!isNonNegativeInt(body.correctKeystrokes, 100_000)) {
    return { ok: false, error: "Invalid or missing correctKeystrokes value." };
  }

  if (!Array.isArray(body.telemetry) || body.telemetry.length > 3_700) {
    return { ok: false, error: "Invalid or missing telemetry array." };
  }

  const telemetry: TelemetrySnapshot[] = [];
  for (const item of body.telemetry) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Malformed telemetry entry." };
    }
    const snap = item as Record<string, unknown>;
    if (
      !isFiniteNumber(snap.second, 0, 3_700) ||
      !isNonNegativeInt(snap.wpm, 500) ||
      !isNonNegativeInt(snap.rawWpm, 600) ||
      !isNonNegativeInt(snap.errorsCount, 10_000)
    ) {
      return { ok: false, error: "Invalid telemetry snapshot metrics." };
    }
    telemetry.push({
      second: snap.second,
      wpm: snap.wpm,
      rawWpm: snap.rawWpm,
      errorsCount: snap.errorsCount,
    });
  }

  const cs = body.charStats as Record<string, unknown> | undefined;
  if (
    !cs ||
    typeof cs !== "object" ||
    !isNonNegativeInt(cs.correct, 50_000) ||
    !isNonNegativeInt(cs.incorrect, 50_000) ||
    !isNonNegativeInt(cs.extra, 50_000) ||
    !isNonNegativeInt(cs.missed, 50_000)
  ) {
    return { ok: false, error: "Invalid charStats payload." };
  }

  const ts = body.timingSummary as Record<string, unknown> | undefined;
  if (
    !ts ||
    typeof ts !== "object" ||
    !isFiniteNumber(ts.elapsedMs, 1, 3_600_000) ||
    !isNonNegativeInt(ts.keystrokeCount, 100_000) ||
    !isFiniteNumber(ts.flightMeanMs, 0, 60_000) ||
    !isFiniteNumber(ts.flightStdDevMs, 0, 60_000) ||
    !isFiniteNumber(ts.flightMinMs, 0, 60_000) ||
    !isFiniteNumber(ts.flightMaxMs, 0, 600_000) ||
    !isFiniteNumber(ts.dwellMeanMs, 0, 60_000) ||
    !isFiniteNumber(ts.dwellStdDevMs, 0, 60_000) ||
    !isFiniteNumber(ts.burstMaxWpm, 0, 5_000) ||
    !isFiniteNumber(ts.identicalRatio, 0, 1)
  ) {
    return { ok: false, error: "Invalid or missing keystroke timing summary." };
  }

  return {
    ok: true,
    data: {
      testToken: body.testToken.trim(),
      wordStreamHash: body.wordStreamHash,
      mode: mode as PersistedMode,
      modeValue,
      language,
      wpm: body.wpm,
      rawWpm: body.rawWpm,
      accuracy: body.accuracy,
      consistency: body.consistency,
      completedWords: body.completedWords,
      correctSpaces: body.correctSpaces,
      correctKeystrokes: body.correctKeystrokes,
      telemetry,
      charStats: {
        correct: cs.correct,
        incorrect: cs.incorrect,
        extra: cs.extra,
        missed: cs.missed,
      },
      timingSummary: {
        elapsedMs: ts.elapsedMs,
        keystrokeCount: ts.keystrokeCount,
        flightMeanMs: ts.flightMeanMs,
        flightStdDevMs: ts.flightStdDevMs,
        flightMinMs: ts.flightMinMs,
        flightMaxMs: ts.flightMaxMs,
        dwellMeanMs: ts.dwellMeanMs,
        dwellStdDevMs: ts.dwellStdDevMs,
        burstMaxWpm: ts.burstMaxWpm,
        identicalRatio: ts.identicalRatio,
      },
    },
  };
}

export function normalizeCharStats(json: unknown): CharacterBreakdown {
  if (!json || typeof json !== "object") {
    return { correct: 0, incorrect: 0, extra: 0, missed: 0 };
  }
  const obj = json as Record<string, unknown>;
  return {
    correct: typeof obj.correct === "number" ? obj.correct : 0,
    incorrect: typeof obj.incorrect === "number" ? obj.incorrect : 0,
    extra: typeof obj.extra === "number" ? obj.extra : 0,
    missed: typeof obj.missed === "number" ? obj.missed : 0,
  };
}

function generateUniqueId(): string {
  if (
    typeof globalThis !== "undefined" &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `pb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Minimal transaction interface matched by PrismaClient so transactional logic
 * can be verified cleanly in unit tests without requiring a live DB server.
 */
export interface ResultsTransactionClient {
  $queryRaw?: <T = unknown>(
    query: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<T>;
  consumedTestToken?: {
    create: (args: {
      data: {
        tokenHash: string;
        userId: string | null;
        expiresAt: Date;
      };
    }) => Promise<unknown>;
  };
  testResult: {
    create: (args: {
      data: {
        userId: string;
        mode: string;
        modeValue: string;
        language: string;
        wpm: number;
        rawWpm: number;
        accuracy: number;
        consistency: number;
        charStatsJson: {
          correct: number;
          incorrect: number;
          extra: number;
          missed: number;
        };
        isRankedEligible: boolean;
      };
    }) => Promise<StoredTestResultRecord>;
  };
  personalBest: {
    findUnique: (args: {
      where: {
        userId_mode_modeValue: {
          userId: string;
          mode: string;
          modeValue: string;
        };
      };
    }) => Promise<StoredPersonalBestRecord | null>;
    upsert: (args: {
      where: {
        userId_mode_modeValue: {
          userId: string;
          mode: string;
          modeValue: string;
        };
      };
      create: {
        userId: string;
        mode: string;
        modeValue: string;
        bestWpm: number;
        bestAccuracy: number;
        resultId: string;
      };
      update: {
        bestWpm: number;
        bestAccuracy: number;
        resultId: string;
      };
    }) => Promise<StoredPersonalBestRecord>;
    atomicUpsertIfHigher?: (args: {
      userId: string;
      mode: string;
      modeValue: string;
      bestWpm: number;
      bestAccuracy: number;
      resultId: string;
    }) => Promise<{
      personalBest: StoredPersonalBestRecord;
      isNewPersonalBest: boolean;
      previousBestWpm: number | null;
    }>;
  };
}

export interface ResultsDatabaseClient {
  $transaction: <T>(
    fn: (tx: ResultsTransactionClient) => Promise<T>
  ) => Promise<T>;
}

export interface SaveResultOutcome {
  result: StoredTestResultRecord;
  personalBest: StoredPersonalBestRecord;
  isNewPersonalBest: boolean;
  previousBestWpm: number | null;
}

export async function saveTestResultInTransaction(
  tx: ResultsTransactionClient,
  userId: string,
  payload: PersistResultValues,
  tokenMeta?: { tokenHash: string; expiresAt: Date }
): Promise<SaveResultOutcome> {
  if (tokenMeta && tx.consumedTestToken) {
    await tx.consumedTestToken.create({
      data: {
        tokenHash: tokenMeta.tokenHash,
        userId,
        expiresAt: tokenMeta.expiresAt,
      },
    });
  }

  const isRankedEligible =
    payload.isRankedEligible ??
    (payload.mode === "time" || payload.mode === "words");

  const createdResult = await tx.testResult.create({
    data: {
      userId,
      mode: payload.mode,
      modeValue: payload.modeValue,
      language: payload.language,
      wpm: payload.wpm,
      rawWpm: payload.rawWpm,
      accuracy: payload.accuracy,
      consistency: payload.consistency,
      charStatsJson: { ...payload.charStats },
      isRankedEligible,
    },
  });

  const compositeKey = {
    userId,
    mode: payload.mode,
    modeValue: payload.modeValue,
  };

  // Atomic conditional upsert in PostgreSQL: guarantees concurrent submissions
  // can never downgrade a higher bestWpm or fail on initial conflicting inserts.
  if (typeof tx.$queryRaw === "function") {
    const newPbId = generateUniqueId();
    const rows = await tx.$queryRaw<
      Array<{ previous_best_wpm: number | null; is_new_pb: boolean }>
    >`
      WITH existing AS (
        SELECT "best_wpm"
        FROM "personal_bests"
        WHERE "user_id" = ${userId}
          AND "mode" = ${payload.mode}
          AND "mode_value" = ${payload.modeValue}
        FOR UPDATE
      ),
      upserted AS (
        INSERT INTO "personal_bests" ("id", "user_id", "mode", "mode_value", "best_wpm", "best_accuracy", "result_id", "updated_at")
        VALUES (${newPbId}, ${userId}, ${payload.mode}, ${payload.modeValue}, ${payload.wpm}, ${payload.accuracy}, ${createdResult.id}, NOW())
        ON CONFLICT ("user_id", "mode", "mode_value") DO UPDATE
        SET "best_wpm" = EXCLUDED."best_wpm",
            "best_accuracy" = EXCLUDED."best_accuracy",
            "result_id" = EXCLUDED."result_id",
            "updated_at" = NOW()
        WHERE "personal_bests"."best_wpm" < EXCLUDED."best_wpm"
        RETURNING "id"
      )
      SELECT
        (SELECT "best_wpm" FROM existing) AS "previous_best_wpm",
        EXISTS(SELECT 1 FROM upserted) AS "is_new_pb"
    `;

    const meta = rows[0] ?? { previous_best_wpm: null, is_new_pb: false };
    const latestPb = await tx.personalBest.findUnique({
      where: { userId_mode_modeValue: compositeKey },
    });

    if (!latestPb) {
      throw new Error("Personal best row missing after atomic upsert.");
    }

    const isNewPb = Boolean(meta.is_new_pb);
    const previousBestWpm =
      meta.previous_best_wpm !== null && meta.previous_best_wpm !== undefined
        ? Number(meta.previous_best_wpm)
        : isNewPb
        ? null
        : latestPb.bestWpm;

    return {
      result: createdResult,
      personalBest: latestPb,
      isNewPersonalBest: isNewPb,
      previousBestWpm,
    };
  }

  // Test-double path supporting explicit atomic CAS helper or serialized in-memory mock
  if (tx.personalBest.atomicUpsertIfHigher) {
    const outcome = await tx.personalBest.atomicUpsertIfHigher({
      userId,
      mode: payload.mode,
      modeValue: payload.modeValue,
      bestWpm: payload.wpm,
      bestAccuracy: payload.accuracy,
      resultId: createdResult.id,
    });
    return {
      result: createdResult,
      ...outcome,
    };
  }

  const existingPb = await tx.personalBest.findUnique({
    where: { userId_mode_modeValue: compositeKey },
  });
  const previousBestWpm = existingPb?.bestWpm ?? null;

  if (!existingPb || payload.wpm > existingPb.bestWpm) {
    const updatedPb = await tx.personalBest.upsert({
      where: { userId_mode_modeValue: compositeKey },
      create: {
        userId,
        mode: payload.mode,
        modeValue: payload.modeValue,
        bestWpm: payload.wpm,
        bestAccuracy: payload.accuracy,
        resultId: createdResult.id,
      },
      update: {
        bestWpm: payload.wpm,
        bestAccuracy: payload.accuracy,
        resultId: createdResult.id,
      },
    });

    return {
      result: createdResult,
      personalBest: updatedPb,
      isNewPersonalBest: true,
      previousBestWpm,
    };
  }

  return {
    result: createdResult,
    personalBest: existingPb,
    isNewPersonalBest: false,
    previousBestWpm,
  };
}

export async function saveTestResultWithPersonalBest(
  db: ResultsDatabaseClient,
  userId: string,
  payload: PersistResultValues,
  tokenMeta?: { tokenHash: string; expiresAt: Date }
): Promise<SaveResultOutcome> {
  return db.$transaction((tx) =>
    saveTestResultInTransaction(tx, userId, payload, tokenMeta)
  );
}

export function buildPersonalBestsGrid(
  records: ReadonlyArray<{
    mode: string;
    modeValue: string;
    bestWpm: number;
    bestAccuracy?: number;
    updatedAt: Date;
    result?: { accuracy: number; consistency: number } | null;
  }>
): PersonalBestGridSlot[] {
  const byKey = new Map(
    records.map((rec) => [`${rec.mode}:${rec.modeValue}`, rec])
  );

  return PB_GRID_SPECS.map((spec) => {
    const match = byKey.get(`${spec.mode}:${spec.modeValue}`);
    return {
      key: spec.key,
      label: spec.label,
      mode: spec.mode,
      modeValue: spec.modeValue,
      bestWpm: match ? match.bestWpm : null,
      accuracy: match?.result?.accuracy ?? match?.bestAccuracy ?? null,
      consistency: match?.result ? match.result.consistency : null,
      updatedAt: match ? match.updatedAt.toISOString() : null,
    };
  });
}

export interface ProfileDatabaseClient {
  user: {
    findUnique: (args: {
      where: { id: string };
      select: {
        id: true;
        username: true;
        email: true;
        avatarUrl: true;
        createdAt: true;
      };
    }) => Promise<{
      id: string;
      username: string;
      email: string | null;
      avatarUrl: string | null;
      createdAt: Date;
    } | null>;
  };
  testResult: {
    count: (args: { where: { userId: string } }) => Promise<number>;
    aggregate: (args: {
      where: { userId: string };
      _avg: {
        wpm: true;
        rawWpm: true;
        accuracy: true;
        consistency: true;
      };
      _max: {
        wpm: true;
      };
    }) => Promise<{
      _avg: {
        wpm: number | null;
        rawWpm: number | null;
        accuracy: number | null;
        consistency: number | null;
      };
      _max: {
        wpm: number | null;
      };
    }>;
    findMany: (args: {
      where: { userId: string };
      orderBy: { createdAt: "asc" | "desc" };
      skip?: number;
      take?: number;
    }) => Promise<StoredTestResultRecord[]>;
  };
  personalBest: {
    findMany: (args: {
      where: { userId: string };
      include: {
        result: {
          select: { accuracy: true; consistency: true };
        };
      };
    }) => Promise<
      Array<
        StoredPersonalBestRecord & {
          result: { accuracy: number; consistency: number } | null;
        }
      >
    >;
  };
}

export async function getUserProfileDashboard(
  db: ProfileDatabaseClient,
  userId: string,
  options: { page?: number; pageSize?: number } = {}
): Promise<ProfileDashboardData | null> {
  const pageSize = Math.min(50, Math.max(1, Math.floor(options.pageSize ?? 10)));
  const requestedPage = Math.max(1, Math.floor(options.page ?? 1));

  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      email: true,
      avatarUrl: true,
      createdAt: true,
    },
  });

  if (!user) return null;

  const [totalCount, aggregates, personalBestRows, recentProgressionRows] =
    await Promise.all([
      db.testResult.count({ where: { userId } }),
      db.testResult.aggregate({
        where: { userId },
        _avg: {
          wpm: true,
          rawWpm: true,
          accuracy: true,
          consistency: true,
        },
        _max: { wpm: true },
      }),
      db.personalBest.findMany({
        where: { userId },
        include: {
          result: {
            select: { accuracy: true, consistency: true },
          },
        },
      }),
      db.testResult.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(requestedPage, totalPages);

  const pagedRows = await db.testResult.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    skip: (safePage - 1) * pageSize,
    take: pageSize,
  });

  const chronological = [...recentProgressionRows].reverse();

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
    },
    stats: {
      totalTests: totalCount,
      averageWpm: Math.round(aggregates._avg.wpm ?? 0),
      averageRawWpm: Math.round(aggregates._avg.rawWpm ?? 0),
      averageAccuracy: Math.round(aggregates._avg.accuracy ?? 0),
      averageConsistency: Math.round(aggregates._avg.consistency ?? 0),
      bestOverallWpm: aggregates._max.wpm ?? 0,
    },
    personalBestsGrid: buildPersonalBestsGrid(personalBestRows),
    historyProgression: chronological.map((row, idx) => ({
      index: idx + 1,
      dateLabel: row.createdAt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
      wpm: row.wpm,
      rawWpm: row.rawWpm,
      accuracy: row.accuracy,
      modeLabel:
        row.mode === "time"
          ? `${row.modeValue}s`
          : row.mode === "words"
            ? `${row.modeValue}w`
            : row.mode,
    })),
    recentHistory: {
      items: pagedRows.map((row) => ({
        id: row.id,
        mode: row.mode,
        modeValue: row.modeValue,
        language: row.language,
        wpm: row.wpm,
        rawWpm: row.rawWpm,
        accuracy: row.accuracy,
        consistency: row.consistency,
        charStats: normalizeCharStats(row.charStatsJson),
        createdAt: row.createdAt.toISOString(),
      })),
      page: safePage,
      pageSize,
      totalCount,
      totalPages,
    },
  };
}
