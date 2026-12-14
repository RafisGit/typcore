import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSafeSessionUser } from "@/auth";
import { LeaderboardsView } from "@/components/LeaderboardsView";
import {
  getLeaderboardData,
  type LeaderboardPayload,
} from "@/lib/leaderboards-service";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "typcore",
  description:
    "Explore All-Time 15s, All-Time 60s, and Daily Top 50 verified typing speed leaderboards on typcore.",
};

async function LeaderboardsLoader() {
  await connection();
  const sessionUser = await getSafeSessionUser({ includeBestWpm: true });
  const dbReady = isDatabaseConfigured();

  let initialData: LeaderboardPayload = {
    tab: "all-time-15s",
    languageFilter: "all",
    entries: [],
    currentUserRank: null,
    cacheSource: "db",
    generatedAt: new Date().toISOString(),
  };

  if (dbReady) {
    try {
      initialData = await getLeaderboardData(
        prisma,
        "all-time-15s",
        sessionUser?.id ?? null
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

export default function LeaderboardsPage() {
  return (
    <Suspense fallback={<LeaderboardsSkeleton />}>
      <LeaderboardsLoader />
    </Suspense>
  );
}
