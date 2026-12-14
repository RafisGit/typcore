import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getSafeSessionUser } from "@/auth";
import {
  getLeaderboardData,
  isValidLeaderboardLanguage,
  isValidLeaderboardTab,
  type LeaderboardLanguageFilter,
  type LeaderboardTab,
} from "@/lib/leaderboards-service";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { buildRequestClientBucket, checkRateLimit } from "@/lib/rate-limit";

function hasAuthSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some(
    (c) =>
      c.name.startsWith("authjs.session-token") ||
      c.name.startsWith("__Secure-authjs.session-token") ||
      c.name.startsWith("next-auth.session-token") ||
      c.name.startsWith("__Secure-next-auth.session-token")
  );
}

export async function GET(request: NextRequest) {
  const isExplicitPublic = request.nextUrl.searchParams.get("public") === "1";
  const shouldResolveSession = !isExplicitPublic && hasAuthSessionCookie(request);

  const sessionUser = shouldResolveSession ? await getSafeSessionUser() : null;
  const clientBucket = buildRequestClientBucket("leaderboards", request);
  const rateChecks = [checkRateLimit(clientBucket, 60, 60_000)];
  if (sessionUser) {
    rateChecks.push(
      checkRateLimit(`leaderboards:user:${sessionUser.id}`, 60, 60_000)
    );
  }
  const rateResults = await Promise.all(rateChecks);
  const blocked = rateResults.find((r) => !r.allowed);
  if (blocked) {
    return NextResponse.json(
      { error: "Too many leaderboard requests. Please wait a moment." },
      {
        status: 429,
        headers: {
          "Retry-After": String(blocked.retryAfterSeconds),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  const tabParam = request.nextUrl.searchParams.get("tab");
  const tab: LeaderboardTab = isValidLeaderboardTab(tabParam)
    ? tabParam
    : "all-time-15s";
  const langParam = request.nextUrl.searchParams.get("lang");
  const languageFilter: LeaderboardLanguageFilter = isValidLeaderboardLanguage(
    langParam
  )
    ? langParam
    : "all";

  const cacheControlHeader = isExplicitPublic
    ? "public, s-maxage=20, stale-while-revalidate=60"
    : "private, no-store";

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        tab,
        languageFilter,
        entries: [],
        currentUserRank: null,
        cacheSource: "db",
        generatedAt: new Date().toISOString(),
        databaseConfigured: false,
      },
      {
        headers: {
          "Cache-Control": cacheControlHeader,
        },
      }
    );
  }

  try {
    const payload = await getLeaderboardData(
      prisma,
      tab,
      sessionUser?.id ?? null,
      new Date(),
      languageFilter
    );
    return NextResponse.json(
      {
        ...payload,
        databaseConfigured: true,
      },
      {
        headers: {
          "Cache-Control": cacheControlHeader,
          "X-RateLimit-Remaining": String(rateResults[0].remaining),
        },
      }
    );
  } catch (err) {
    console.error("Failed to load leaderboard:", err);
    return NextResponse.json(
      { error: "Failed to load leaderboard." },
      { status: 500 }
    );
  }
}
