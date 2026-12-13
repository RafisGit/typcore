import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getSafeSessionUser } from "@/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";
import {
  getUserTutorialProgress,
  sanitizeTutorialProgress,
  saveUserTutorialProgress,
} from "@/lib/tutorial-progress";

export async function GET(request: NextRequest) {
  const sessionUser = await getSafeSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const clientIp = extractTrustedClientIp(request);
  const rateChecks = [checkRateLimit(`learn:get:user:${sessionUser.id}`, 60, 60_000)];
  if (clientIp) {
    rateChecks.push(checkRateLimit(`learn:get:ip:${clientIp}`, 90, 60_000));
  }
  const [userRate, ipRate] = await Promise.all(rateChecks);
  if (!userRate.allowed || (ipRate && !ipRate.allowed)) {
    const retryAfter = Math.max(
      userRate.retryAfterSeconds,
      ipRate?.retryAfterSeconds ?? 0
    );
    return NextResponse.json(
      { error: "Too many tutorial progress requests." },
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

  try {
    const progress = await getUserTutorialProgress(prisma, sessionUser.id);
    if (!progress) {
      return NextResponse.json(
        { error: "User profile not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ progress, databaseConfigured: true });
  } catch (err) {
    console.error("Failed to fetch tutorial progress:", err);
    return NextResponse.json(
      { error: "Failed to load tutorial progress." },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const sessionUser = await getSafeSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const clientIp = extractTrustedClientIp(request);
  const rateChecks = [checkRateLimit(`learn:put:user:${sessionUser.id}`, 45, 60_000)];
  if (clientIp) {
    rateChecks.push(checkRateLimit(`learn:put:ip:${clientIp}`, 60, 60_000));
  }
  const [userRate, ipRate] = await Promise.all(rateChecks);
  if (!userRate.allowed || (ipRate && !ipRate.allowed)) {
    const retryAfter = Math.max(
      userRate.retryAfterSeconds,
      ipRate?.retryAfterSeconds ?? 0
    );
    return NextResponse.json(
      { error: "Too many save attempts. Please wait a moment." },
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const incomingRaw =
    body && typeof body === "object" && !Array.isArray(body) && "progress" in body
      ? (body as { progress: unknown }).progress
      : body;

  const incoming = sanitizeTutorialProgress(incomingRaw);

  try {
    const merged = await saveUserTutorialProgress(prisma, sessionUser.id, incoming);
    if (!merged) {
      return NextResponse.json(
        { error: "User profile not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ progress: merged, databaseConfigured: true });
  } catch (err) {
    console.error("Failed to save tutorial progress:", err);
    return NextResponse.json(
      { error: "Failed to save tutorial progress." },
      { status: 500 }
    );
  }
}
