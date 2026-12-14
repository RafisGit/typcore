import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSafeSessionUser } from "@/auth";
import { LeaderboardsView } from "@/components/LeaderboardsView";
import {
  getLeaderboardData,
  isValidLeaderboardLanguage,
  isValidLeaderboardTab,
  type LeaderboardLanguageFilter,
  type LeaderboardPayload,
  type LeaderboardTab,
} from "@/lib/leaderboards-service";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "typcore",
  description:
    "Explore All-Time 15s, All-Time 30s, All-Time 60s, and Daily Top 50 verified typing speed leaderboards on typcore.",
};

interface LeaderboardsSearchParams {
  tab?: string | string[];
  lang?: string | string[];
}

function firstParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

async function LeaderboardsLoader({
  searchParams,
}: {
  searchParams: Promise<LeaderboardsSearchParams>;
}) {
  await connection();
  const [resolvedParams, sessionUser] = await Promise.all([
    searchParams,
    getSafeSessionUser({ includeBestWpm: true }),
  ]);
  const rawTab = firstParam(resolvedParams?.tab);
  const rawLang = firstParam(resolvedParams?.lang);
  const initialTab: LeaderboardTab = isValidLeaderboardTab(rawTab)
    ? rawTab
    : "all-time-15s";
  const initialLang: LeaderboardLanguageFilter = isValidLeaderboardLanguage(rawLang)
    ? rawLang
    : "all";
  const dbReady = isDatabaseConfigured();

  let initialData: LeaderboardPayload = {
    tab: initialTab,
    languageFilter: initialLang,
    entries: [],
    currentUserRank: null,
    cacheSource: "db",
    generatedAt: new Date().toISOString(),
  };

  if (dbReady) {
    try {
      initialData = await getLeaderboardData(
        prisma,
        initialTab,
        sessionUser?.id ?? null,
        new Date(),
        initialLang
      );
    } catch {
      // Render gracefully with empty table when DB is unreachable
    }
  }

  return (
    <LeaderboardsView
      initialData={initialData}
      isSignedIn={Boolean(sessionUser)}
      databaseConfigured={dbReady}
      userBestWpm={sessionUser?.bestWpm ?? 0}
    />
  );
}

function LeaderboardsSkeleton() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <div className="h-12 w-64 animate-pulse rounded-xl bg-bg-card" />
      <div className="h-12 w-full animate-pulse rounded-xl bg-bg-card" />
      <div className="h-96 w-full animate-pulse rounded-2xl bg-bg-card" />
    </div>
  );
}

export default function LeaderboardsPage({
  searchParams,
}: {
  searchParams: Promise<LeaderboardsSearchParams>;
}) {
  return (
    <Suspense fallback={<LeaderboardsSkeleton />}>
      <LeaderboardsLoader searchParams={searchParams} />
    </Suspense>
  );
}
