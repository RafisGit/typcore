import { getCachedOrCompute, invalidateCacheKeys } from "./cache.ts";
import {
  LEADERBOARD_LANGUAGE_FILTERS,
  LEADERBOARD_TABS,
  type LeaderboardEntry,
  type LeaderboardLanguageFilter,
  type LeaderboardPayload,
  type LeaderboardTab,
  type LeaderboardUserRankSummary,
} from "./leaderboard-meta.ts";
import { isValidWordLanguage, type WordLanguage } from "./test-config-meta.ts";

export {
  LEADERBOARD_LANGUAGE_FILTERS,
  LEADERBOARD_TABS,
  type LeaderboardEntry,
  type LeaderboardLanguageFilter,
  type LeaderboardPayload,
  type LeaderboardTab,
  type LeaderboardUserRankSummary,
};

export function getStartOfUtcDay(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
}

export function isValidLeaderboardLanguage(
  value: string | null
): value is LeaderboardLanguageFilter {
  return value === "all" || isValidWordLanguage(value);
}

export function getLanguageVariants(
  languageFilter: WordLanguage
): [string, string, string, string] {
  return [
    languageFilter,
    `${languageFilter}+punct`,
    `${languageFilter}+num`,
    `${languageFilter}+punct+num`,
  ];
}

export function getLeaderboardCacheKey(
  tab: LeaderboardTab,
  now = new Date(),
  languageFilter: LeaderboardLanguageFilter = "all"
): string {
  const langSegment = languageFilter === "all" ? "" : `:${languageFilter}`;
  if (tab === "daily-top-50") {
    const dayKey = now.toISOString().slice(0, 10);
    return `lb:${tab}${langSegment}:${dayKey}`;
  }
  return `lb:${tab}${langSegment}`;
}

export async function invalidateAllLeaderboards(now = new Date()): Promise<void> {
  const keys: string[] = [];
  for (const tab of LEADERBOARD_TABS) {
    for (const lang of LEADERBOARD_LANGUAGE_FILTERS) {
      keys.push(getLeaderboardCacheKey(tab.id, now, lang.id));
    }
  }
  await invalidateCacheKeys(keys);
}

export function isValidLeaderboardTab(value: string | null): value is LeaderboardTab {
  return (
    value === "all-time-15s" ||
    value === "all-time-60s" ||
    value === "daily-top-50"
  );
}

interface RawLeaderboardRow {
  userId: string;
  username: string;
  avatarUrl: string | null;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  mode: string;
  modeValue: string;
  language?: string;
  recordedAt: string;
}

export interface LeaderboardDatabaseClient {
  $queryRaw?: <T = unknown>(
    query: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<T>;
  personalBest: {
    findMany: (args: {
      where: { mode: string; modeValue: string };
      orderBy: Array<{ bestWpm?: "desc"; updatedAt?: "asc" }>;
      take: number;
      include: {
        user: { select: { id: true; username: true; avatarUrl: true } };
        result: {
          select: {
            rawWpm: true;
            accuracy: true;
            consistency: true;
            createdAt: true;
            language?: true;
          };
        };
      };
    }) => Promise<
      Array<{
        userId: string;
        mode: string;
        modeValue: string;
        bestWpm: number;
        updatedAt: Date;
        user: { id: string; username: string; avatarUrl: string | null };
        result: {
          rawWpm: number;
          accuracy: number;
          consistency: number;
          createdAt: Date;
          language?: string;
        };
      }>
    >;
    findUnique: (args: {
      where: {
        userId_mode_modeValue: {
          userId: string;
          mode: string;
          modeValue: string;
        };
      };
      include: {
        result: { select: { accuracy: true } };
      };
    }) => Promise<{
      bestWpm: number;
      updatedAt: Date;
      result: { accuracy: number };
    } | null>;
    count: (args: {
      where: {
        mode: string;
        modeValue: string;
        bestWpm?: { gt: number };
        OR?: Array<
          | { bestWpm: { gt: number } }
          | { bestWpm: number; updatedAt: { lt: Date } }
        >;
      };
    }) => Promise<number>;
  };
  testResult: {
    findMany: (args: {
      where: {
        createdAt?: { gte: Date };
        mode?: string | { in: string[] };
        modeValue?: string;
        language?: { in: string[] };
        isRankedEligible?: boolean;
      };
      orderBy: Array<{ wpm?: "desc"; accuracy?: "desc"; createdAt?: "asc" }>;
      distinct?: ["userId"];
      take?: number;
      include: {
        user: { select: { id: true; username: true; avatarUrl: true } };
      };
    }) => Promise<
      Array<{
        userId: string;
        mode: string;
        modeValue: string;
        language?: string;
        wpm: number;
        rawWpm: number;
        accuracy: number;
        consistency: number;
        isRankedEligible?: boolean;
        createdAt: Date;
        user: { id: string; username: string; avatarUrl: string | null };
      }>
    >;
    findFirst: (args: {
      where: {
        userId: string;
        createdAt?: { gte: Date };
        mode?: string | { in: string[] };
        modeValue?: string;
        language?: { in: string[] };
        isRankedEligible?: boolean;
      };
      orderBy: Array<{ wpm?: "desc"; accuracy?: "desc"; createdAt?: "asc" }>;
      select: { wpm: true; accuracy: true; createdAt: true };
    }) => Promise<{ wpm: number; accuracy: number; createdAt: Date } | null>;
  };
}

interface SqlDailyRow {
  userId: string;
  username: string;
  avatarUrl: string | null;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  mode: string;
  modeValue: string;
  language?: string;
  createdAt: Date | string;
}

function mapSqlRowsToRaw(sqlRows: readonly SqlDailyRow[]): RawLeaderboardRow[] {
  return sqlRows.map((row) => ({
    userId: row.userId,
    username: row.username,
    avatarUrl: row.avatarUrl,
    wpm: Number(row.wpm),
    rawWpm: Number(row.rawWpm),
    accuracy: Number(row.accuracy),
    consistency: Number(row.consistency),
    mode: row.mode,
    modeValue: row.modeValue,
    language: row.language ?? "english_200",
    recordedAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : new Date(row.createdAt).toISOString(),
  }));
}

export async function getLeaderboardData(
  db: LeaderboardDatabaseClient,
  tab: LeaderboardTab,
  currentUserId: string | null,
  now = new Date(),
  languageFilter: LeaderboardLanguageFilter = "all"
): Promise<LeaderboardPayload> {
  const safeLanguageFilter: LeaderboardLanguageFilter = isValidLeaderboardLanguage(
    languageFilter
  )
    ? languageFilter
    : "all";
  const cacheKey = getLeaderboardCacheKey(tab, now, safeLanguageFilter);
  const ttlSeconds = tab === "daily-top-50" ? 15 : 30;
  const dayStart = getStartOfUtcDay(now);
  const langVariants =
    safeLanguageFilter === "all"
      ? null
      : getLanguageVariants(safeLanguageFilter);

  const cached = await getCachedOrCompute<RawLeaderboardRow[]>(
    cacheKey,
    ttlSeconds,
    async () => {
      if (tab === "daily-top-50") {
        if (typeof db.$queryRaw === "function") {
          const sqlRows = langVariants
            ? await db.$queryRaw<SqlDailyRow[]>`
                SELECT
                  ranked."userId",
                  ranked."username",
                  ranked."avatarUrl",
                  ranked."wpm",
                  ranked."rawWpm",
                  ranked."accuracy",
                  ranked."consistency",
                  ranked."mode",
                  ranked."modeValue",
                  ranked."language",
                  ranked."createdAt"
                FROM (
                  SELECT DISTINCT ON (tr."user_id")
                    tr."user_id" AS "userId",
                    u."username" AS "username",
                    u."avatar_url" AS "avatarUrl",
                    tr."wpm" AS "wpm",
                    tr."raw_wpm" AS "rawWpm",
                    tr."accuracy" AS "accuracy",
                    tr."consistency" AS "consistency",
                    tr."mode" AS "mode",
                    tr."mode_value" AS "modeValue",
                    tr."language" AS "language",
                    tr."created_at" AS "createdAt"
                  FROM "test_results" tr
                  INNER JOIN "users" u ON u."id" = tr."user_id"
                  WHERE tr."created_at" >= ${dayStart}
                    AND tr."is_ranked_eligible" = true
                    AND tr."mode" IN ('time', 'words')
                    AND tr."language" IN (${langVariants[0]}, ${langVariants[1]}, ${langVariants[2]}, ${langVariants[3]})
                  ORDER BY tr."user_id", tr."wpm" DESC, tr."accuracy" DESC, tr."created_at" ASC
                ) AS ranked
                ORDER BY ranked."wpm" DESC, ranked."accuracy" DESC, ranked."createdAt" ASC
                LIMIT 50
              `
            : await db.$queryRaw<SqlDailyRow[]>`
                SELECT
                  ranked."userId",
                  ranked."username",
                  ranked."avatarUrl",
                  ranked."wpm",
                  ranked."rawWpm",
                  ranked."accuracy",
                  ranked."consistency",
                  ranked."mode",
                  ranked."modeValue",
                  ranked."language",
                  ranked."createdAt"
                FROM (
                  SELECT DISTINCT ON (tr."user_id")
                    tr."user_id" AS "userId",
                    u."username" AS "username",
                    u."avatar_url" AS "avatarUrl",
                    tr."wpm" AS "wpm",
                    tr."raw_wpm" AS "rawWpm",
                    tr."accuracy" AS "accuracy",
                    tr."consistency" AS "consistency",
                    tr."mode" AS "mode",
                    tr."mode_value" AS "modeValue",
                    tr."language" AS "language",
                    tr."created_at" AS "createdAt"
                  FROM "test_results" tr
                  INNER JOIN "users" u ON u."id" = tr."user_id"
                  WHERE tr."created_at" >= ${dayStart}
                    AND tr."is_ranked_eligible" = true
                    AND tr."mode" IN ('time', 'words')
                  ORDER BY tr."user_id", tr."wpm" DESC, tr."accuracy" DESC, tr."created_at" ASC
                ) AS ranked
                ORDER BY ranked."wpm" DESC, ranked."accuracy" DESC, ranked."createdAt" ASC
                LIMIT 50
              `;

          return mapSqlRowsToRaw(sqlRows);
        }

        const rows = await db.testResult.findMany({
          where: {
            createdAt: { gte: dayStart },
            isRankedEligible: true,
            mode: { in: ["time", "words"] },
            ...(langVariants ? { language: { in: langVariants } } : {}),
          },
          orderBy: [{ wpm: "desc" }, { accuracy: "desc" }, { createdAt: "asc" }],
          distinct: ["userId"],
          take: 50,
          include: {
            user: {
              select: { id: true, username: true, avatarUrl: true },
            },
          },
        });

        return rows.map((row) => ({
          userId: row.user.id,
          username: row.user.username,
          avatarUrl: row.user.avatarUrl,
          wpm: row.wpm,
          rawWpm: row.rawWpm,
          accuracy: row.accuracy,
          consistency: row.consistency,
          mode: row.mode,
          modeValue: row.modeValue,
          language: row.language ?? "english_200",
          recordedAt: row.createdAt.toISOString(),
        }));
      }

      const targetSeconds = tab === "all-time-15s" ? "15" : "60";

      // Language-specific All-Time rankings evaluate each typist's best ranked run in that language set
      if (langVariants) {
        if (typeof db.$queryRaw === "function") {
          const sqlRows = await db.$queryRaw<SqlDailyRow[]>`
            SELECT
              ranked."userId",
              ranked."username",
              ranked."avatarUrl",
              ranked."wpm",
              ranked."rawWpm",
              ranked."accuracy",
              ranked."consistency",
              ranked."mode",
              ranked."modeValue",
              ranked."language",
              ranked."createdAt"
            FROM (
              SELECT DISTINCT ON (tr."user_id")
                tr."user_id" AS "userId",
                u."username" AS "username",
                u."avatar_url" AS "avatarUrl",
                tr."wpm" AS "wpm",
                tr."raw_wpm" AS "rawWpm",
                tr."accuracy" AS "accuracy",
                tr."consistency" AS "consistency",
                tr."mode" AS "mode",
                tr."mode_value" AS "modeValue",
                tr."language" AS "language",
                tr."created_at" AS "createdAt"
              FROM "test_results" tr
              INNER JOIN "users" u ON u."id" = tr."user_id"
              WHERE tr."is_ranked_eligible" = true
                AND tr."mode" = 'time'
                AND tr."mode_value" = ${targetSeconds}
                AND tr."language" IN (${langVariants[0]}, ${langVariants[1]}, ${langVariants[2]}, ${langVariants[3]})
              ORDER BY tr."user_id", tr."wpm" DESC, tr."accuracy" DESC, tr."created_at" ASC
            ) AS ranked
            ORDER BY ranked."wpm" DESC, ranked."accuracy" DESC, ranked."createdAt" ASC
            LIMIT 50
          `;
          return mapSqlRowsToRaw(sqlRows);
        }

        const rows = await db.testResult.findMany({
          where: {
            isRankedEligible: true,
            mode: "time",
            modeValue: targetSeconds,
            language: { in: langVariants },
          },
          orderBy: [{ wpm: "desc" }, { accuracy: "desc" }, { createdAt: "asc" }],
          distinct: ["userId"],
          take: 50,
          include: {
            user: {
              select: { id: true, username: true, avatarUrl: true },
            },
          },
        });

        return rows.map((row) => ({
          userId: row.user.id,
          username: row.user.username,
          avatarUrl: row.user.avatarUrl,
          wpm: row.wpm,
          rawWpm: row.rawWpm,
          accuracy: row.accuracy,
          consistency: row.consistency,
          mode: row.mode,
          modeValue: row.modeValue,
          language: row.language ?? "english_200",
          recordedAt: row.createdAt.toISOString(),
        }));
      }

      const pbRows = await db.personalBest.findMany({
        where: { mode: "time", modeValue: targetSeconds },
        orderBy: [{ bestWpm: "desc" }, { updatedAt: "asc" }],
        take: 50,
        include: {
          user: {
            select: { id: true, username: true, avatarUrl: true },
          },
          result: {
            select: {
              rawWpm: true,
              accuracy: true,
              consistency: true,
              createdAt: true,
              language: true,
            },
          },
        },
      });

      return pbRows.map((row) => ({
        userId: row.user.id,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl,
        wpm: row.bestWpm,
        rawWpm: row.result.rawWpm,
        accuracy: row.result.accuracy,
        consistency: row.result.consistency,
        mode: row.mode,
        modeValue: row.modeValue,
        language: row.result.language ?? "english_200",
        recordedAt: row.result.createdAt.toISOString(),
      }));
    }
  );

  const entries: LeaderboardEntry[] = cached.data.map((row, idx) => ({
    rank: idx + 1,
    ...row,
    language: row.language ?? "english_200",
    isCurrentUser: Boolean(currentUserId && row.userId === currentUserId),
  }));

  let currentUserRank: LeaderboardUserRankSummary | null = null;
  if (currentUserId) {
    const matched = entries.find((e) => e.isCurrentUser);
    if (matched) {
      currentUserRank = {
        rank: matched.rank,
        wpm: matched.wpm,
        accuracy: matched.accuracy,
        inTop50: true,
      };
    } else if (tab === "daily-top-50") {
      const userBestToday = await db.testResult.findFirst({
        where: {
          userId: currentUserId,
          createdAt: { gte: dayStart },
          isRankedEligible: true,
          mode: { in: ["time", "words"] },
          ...(langVariants ? { language: { in: langVariants } } : {}),
        },
        orderBy: [{ wpm: "desc" }, { accuracy: "desc" }, { createdAt: "asc" }],
        select: { wpm: true, accuracy: true, createdAt: true },
      });

      if (userBestToday) {
        let computedRank: number | null = null;
        if (typeof db.$queryRaw === "function") {
          const rankRows = langVariants
            ? await db.$queryRaw<Array<{ ahead: number }>>`
                WITH user_bests AS (
                  SELECT DISTINCT ON ("user_id")
                    "user_id",
                    "wpm",
                    "accuracy",
                    "created_at"
                  FROM "test_results"
                  WHERE "created_at" >= ${dayStart}
                    AND "is_ranked_eligible" = true
                    AND "mode" IN ('time', 'words')
                    AND "language" IN (${langVariants[0]}, ${langVariants[1]}, ${langVariants[2]}, ${langVariants[3]})
                  ORDER BY "user_id", "wpm" DESC, "accuracy" DESC, "created_at" ASC
                )
                SELECT COUNT(*)::int AS "ahead"
                FROM user_bests
                WHERE "wpm" > ${userBestToday.wpm}
                   OR ("wpm" = ${userBestToday.wpm} AND "accuracy" > ${userBestToday.accuracy})
                   OR (
                     "wpm" = ${userBestToday.wpm}
                     AND "accuracy" = ${userBestToday.accuracy}
                     AND "created_at" < ${userBestToday.createdAt}
                   )
              `
            : await db.$queryRaw<Array<{ ahead: number }>>`
                WITH user_bests AS (
                  SELECT DISTINCT ON ("user_id")
                    "user_id",
                    "wpm",
                    "accuracy",
                    "created_at"
                  FROM "test_results"
                  WHERE "created_at" >= ${dayStart}
                    AND "is_ranked_eligible" = true
                    AND "mode" IN ('time', 'words')
                  ORDER BY "user_id", "wpm" DESC, "accuracy" DESC, "created_at" ASC
                )
                SELECT COUNT(*)::int AS "ahead"
                FROM user_bests
                WHERE "wpm" > ${userBestToday.wpm}
                   OR ("wpm" = ${userBestToday.wpm} AND "accuracy" > ${userBestToday.accuracy})
                   OR (
                     "wpm" = ${userBestToday.wpm}
                     AND "accuracy" = ${userBestToday.accuracy}
                     AND "created_at" < ${userBestToday.createdAt}
                   )
              `;
          computedRank = Number(rankRows[0]?.ahead ?? 0) + 1;
        } else {
          const allDailyUsers = await db.testResult.findMany({
            where: {
              createdAt: { gte: dayStart },
              isRankedEligible: true,
              mode: { in: ["time", "words"] },
              ...(langVariants ? { language: { in: langVariants } } : {}),
            },
            orderBy: [
              { wpm: "desc" },
              { accuracy: "desc" },
              { createdAt: "asc" },
            ],
            distinct: ["userId"],
            include: {
              user: { select: { id: true, username: true, avatarUrl: true } },
            },
          });
          const idx = allDailyUsers.findIndex(
            (r) => r.userId === currentUserId
          );
          computedRank = idx >= 0 ? idx + 1 : null;
        }

        currentUserRank = {
          rank: computedRank,
          wpm: userBestToday.wpm,
          accuracy: userBestToday.accuracy,
          inTop50: false,
        };
      } else {
        currentUserRank = {
          rank: null,
          wpm: null,
          accuracy: null,
          inTop50: false,
        };
      }
    } else if (langVariants) {
      const targetSeconds = tab === "all-time-15s" ? "15" : "60";
      const userBest = await db.testResult.findFirst({
        where: {
          userId: currentUserId,
          isRankedEligible: true,
          mode: "time",
          modeValue: targetSeconds,
          language: { in: langVariants },
        },
        orderBy: [{ wpm: "desc" }, { accuracy: "desc" }, { createdAt: "asc" }],
        select: { wpm: true, accuracy: true, createdAt: true },
      });

      if (userBest) {
        let computedRank: number | null = null;
        if (typeof db.$queryRaw === "function") {
          const rankRows = await db.$queryRaw<Array<{ ahead: number }>>`
            WITH user_bests AS (
              SELECT DISTINCT ON ("user_id")
                "user_id",
                "wpm",
                "accuracy",
                "created_at"
              FROM "test_results"
              WHERE "is_ranked_eligible" = true
                AND "mode" = 'time'
                AND "mode_value" = ${targetSeconds}
                AND "language" IN (${langVariants[0]}, ${langVariants[1]}, ${langVariants[2]}, ${langVariants[3]})
              ORDER BY "user_id", "wpm" DESC, "accuracy" DESC, "created_at" ASC
            )
            SELECT COUNT(*)::int AS "ahead"
            FROM user_bests
            WHERE "wpm" > ${userBest.wpm}
               OR ("wpm" = ${userBest.wpm} AND "accuracy" > ${userBest.accuracy})
               OR (
                 "wpm" = ${userBest.wpm}
                 AND "accuracy" = ${userBest.accuracy}
                 AND "created_at" < ${userBest.createdAt}
               )
          `;
          computedRank = Number(rankRows[0]?.ahead ?? 0) + 1;
        } else {
          const allLangUsers = await db.testResult.findMany({
            where: {
              isRankedEligible: true,
              mode: "time",
              modeValue: targetSeconds,
              language: { in: langVariants },
            },
            orderBy: [
              { wpm: "desc" },
              { accuracy: "desc" },
              { createdAt: "asc" },
            ],
            distinct: ["userId"],
            include: {
              user: { select: { id: true, username: true, avatarUrl: true } },
            },
          });
          const idx = allLangUsers.findIndex(
            (r) => r.userId === currentUserId
          );
          computedRank = idx >= 0 ? idx + 1 : null;
        }

        currentUserRank = {
          rank: computedRank,
          wpm: userBest.wpm,
          accuracy: userBest.accuracy,
          inTop50: false,
        };
      } else {
        currentUserRank = {
          rank: null,
          wpm: null,
          accuracy: null,
          inTop50: false,
        };
      }
    } else {
      const targetSeconds = tab === "all-time-15s" ? "15" : "60";
      const userPb = await db.personalBest.findUnique({
        where: {
          userId_mode_modeValue: {
            userId: currentUserId,
            mode: "time",
            modeValue: targetSeconds,
          },
        },
        include: {
          result: { select: { accuracy: true } },
        },
      });

      if (userPb) {
        const ahead = await db.personalBest.count({
          where: {
            mode: "time",
            modeValue: targetSeconds,
            OR: [
              { bestWpm: { gt: userPb.bestWpm } },
              {
                bestWpm: userPb.bestWpm,
                updatedAt: { lt: userPb.updatedAt },
              },
            ],
          },
        });
        currentUserRank = {
          rank: ahead + 1,
          wpm: userPb.bestWpm,
          accuracy: userPb.result.accuracy,
          inTop50: false,
        };
      } else {
        currentUserRank = {
          rank: null,
          wpm: null,
          accuracy: null,
          inTop50: false,
        };
      }
    }
  }

  return {
    tab,
    languageFilter: safeLanguageFilter,
    entries,
    currentUserRank,
    cacheSource: cached.source,
    generatedAt: now.toISOString(),
  };
}
