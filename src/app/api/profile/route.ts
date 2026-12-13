import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getSafeSessionUser } from "@/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";
import { getUserProfileDashboard } from "@/lib/results-service";

export async function GET(request: NextRequest) {
  const sessionUser = await getSafeSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const clientIp = extractTrustedClientIp(request);
  const rateChecks = [checkRateLimit(`profile:user:${sessionUser.id}`, 60, 60_000)];
  if (clientIp) {
    rateChecks.push(checkRateLimit(`profile:ip:${clientIp}`, 90, 60_000));
  }
  const [userRate, ipRate] = await Promise.all(rateChecks);
  if (!userRate.allowed || (ipRate && !ipRate.allowed)) {
    const retryAfter = Math.max(
      userRate.retryAfterSeconds,
      ipRate?.retryAfterSeconds ?? 0
    );
    return NextResponse.json(
      { error: "Too many profile requests. Please wait a moment." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfter),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 }
    );
  }

  const pageParam = Number(request.nextUrl.searchParams.get("page") ?? "1");
  const pageSizeParam = Number(
    request.nextUrl.searchParams.get("pageSize") ?? "10"
  );

  try {
    const profile = await getUserProfileDashboard(prisma, sessionUser.id, {
      page: Number.isFinite(pageParam) ? pageParam : 1,
      pageSize: Number.isFinite(pageSizeParam) ? pageSizeParam : 10,
    });

    if (!profile) {
      return NextResponse.json(
        { error: "User profile not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(profile, {
      headers: {
        "X-RateLimit-Remaining": String(userRate.remaining),
      },
    });
  } catch (err) {
    console.error("Failed to load user profile:", err);
    return NextResponse.json(
      { error: "Failed to load user profile." },
      { status: 500 }
    );
  }
}
