import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getSafeSessionUser } from "@/auth";
import {
  getLeaderboardData,
  isValidLeaderboardTab,
  type LeaderboardTab,
} from "@/lib/leaderboards-service";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { buildRequestClientBucket, checkRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const sessionUser = await getSafeSessionUser();
  const clientBucket = buildRequestClientBucket("leaderboards", request);
  const rateChecks = [checkRateLimit(clientBucket, 60, 60_000)];
  if (sessionUser) {
    rateChecks.push(checkRateLimit(`leaderboards:user:${sessionUser.id}`, 60, 60_000));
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

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      tab,
      entries: [],
      currentUserRank: null,
      cacheSource: "db",
      generatedAt: new Date().toISOString(),
      databaseConfigured: false,
    });
  }

  try {
    const payload = await getLeaderboardData(
      prisma,
      tab,
      sessionUser?.id ?? null
    );
    return NextResponse.json(
      {
        ...payload,
        databaseConfigured: true,
      },
      {
        headers: {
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
