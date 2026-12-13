import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { getSafeSessionUser } from "@/auth";
import { validateAntiCheat } from "@/lib/anti-cheat";
import { invalidateAllLeaderboards } from "@/lib/leaderboards-service";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";
import {
  computeIsRankedEligible,
  saveTestResultInTransaction,
  validateSaveResultPayload,
} from "@/lib/results-service";
import {
  WALL_CLOCK_NETWORK_GRACE_MS,
  hashTestToken,
  isTokenConsumed,
  markTokenConsumed,
  verifySignedTestSessionToken,
} from "@/lib/test-session";

export async function POST(request: Request) {
  const sessionUser = await getSafeSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { error: "Authentication required to save test results." },
      { status: 401 }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 }
    );
  }

  const clientIp = extractTrustedClientIp(request);
  const rateChecks = [checkRateLimit(`results:user:${sessionUser.id}`, 10, 60_000)];
  if (clientIp) {
    rateChecks.push(checkRateLimit(`results:ip:${clientIp}`, 20, 60_000));
  }
  const [userRate, ipRate] = await Promise.all(rateChecks);

  if (!userRate.allowed || (ipRate && !ipRate.allowed)) {
    const retryAfter = Math.max(
      userRate.retryAfterSeconds,
      ipRate?.retryAfterSeconds ?? 0
    );
    return NextResponse.json(
      { error: "Too many test submissions. Please wait a moment and try again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfter),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = validateSaveResultPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const nowMs = Date.now();
  const tokenCheck = verifySignedTestSessionToken(parsed.data.testToken, nowMs);
  if (!tokenCheck.ok) {
    return NextResponse.json(
      { error: tokenCheck.reason, code: "TEST_SESSION_INVALID" },
      { status: 422 }
    );
  }

  const claims = tokenCheck.claims;
  if (claims.userId && claims.userId !== sessionUser.id) {
    return NextResponse.json(
      {
        error: "Test session token belongs to a different user.",
        code: "TEST_SESSION_MISMATCH",
      },
      { status: 403 }
    );
  }

  if (
    claims.mode !== parsed.data.mode ||
    claims.modeValue !== parsed.data.modeValue ||
    claims.language !== parsed.data.language ||
    claims.wordStreamHash !== parsed.data.wordStreamHash
  ) {
    return NextResponse.json(
      {
        error: "Submitted test parameters do not match the issued test session.",
        code: "TEST_SESSION_MISMATCH",
      },
      { status: 422 }
    );
  }

  const serverElapsedMs = nowMs - claims.startedAt;
  if (
    parsed.data.timingSummary.elapsedMs >
    serverElapsedMs + WALL_CLOCK_NETWORK_GRACE_MS
  ) {
    return NextResponse.json(
      {
        error: "Submitted test duration exceeds server wall-clock elapsed time.",
        code: "ANTI_CHEAT_REJECTED",
      },
      { status: 422 }
    );
  }

  if (
    parsed.data.mode === "time" &&
    serverElapsedMs + WALL_CLOCK_NETWORK_GRACE_MS <
      Number(parsed.data.modeValue) * 1000
  ) {
    return NextResponse.json(
      {
        error: "Server wall-clock duration is shorter than selected timed mode.",
        code: "ANTI_CHEAT_REJECTED",
      },
      { status: 422 }
    );
  }

  if (await isTokenConsumed(claims.jti, nowMs)) {
    return NextResponse.json(
      {
        error: "Test session token has already been used.",
        code: "TOKEN_REPLAYED",
      },
      { status: 409 }
    );
  }

  const verdict = validateAntiCheat({
    mode: parsed.data.mode,
    modeValue: parsed.data.modeValue,
    wpm: parsed.data.wpm,
    rawWpm: parsed.data.rawWpm,
    accuracy: parsed.data.accuracy,
    consistency: parsed.data.consistency,
    charStats: parsed.data.charStats,
    completedWords: parsed.data.completedWords,
    correctSpaces: parsed.data.correctSpaces,
    correctKeystrokes: parsed.data.correctKeystrokes,
    telemetry: parsed.data.telemetry,
    timingSummary: parsed.data.timingSummary,
  });

  if (!verdict.ok) {
    return NextResponse.json(
      {
        error: verdict.reason,
        code: "ANTI_CHEAT_REJECTED",
      },
      { status: 422 }
    );
  }

  try {
    const isRankedEligible = computeIsRankedEligible(
      parsed.data.mode,
      parsed.data.timingSummary.keystrokeCount,
      parsed.data.timingSummary.elapsedMs
    );
    const outcome = await prisma.$transaction((tx) =>
      saveTestResultInTransaction(
        tx,
        sessionUser.id,
        {
          mode: parsed.data.mode,
          modeValue: parsed.data.modeValue,
          language: parsed.data.language,
          wpm: verdict.computed.wpm,
          rawWpm: verdict.computed.rawWpm,
          accuracy: verdict.computed.accuracy,
          consistency: verdict.computed.consistency,
          charStats: parsed.data.charStats,
          isRankedEligible,
        },
        {
          tokenHash: hashTestToken(claims.jti),
          expiresAt: new Date(claims.expiresAt),
        }
      )
    );

    await markTokenConsumed(claims.jti, claims.expiresAt, nowMs);

    // Opportunistically purge expired nonces without blocking response latency.
    void prisma.consumedTestToken
      .deleteMany({ where: { expiresAt: { lt: new Date(nowMs) } } })
      .catch(() => {});

    await invalidateAllLeaderboards();

    return NextResponse.json(
      {
        result: {
          id: outcome.result.id,
          mode: outcome.result.mode,
          modeValue: outcome.result.modeValue,
          wpm: outcome.result.wpm,
          rawWpm: outcome.result.rawWpm,
          accuracy: outcome.result.accuracy,
          consistency: outcome.result.consistency,
          createdAt: outcome.result.createdAt.toISOString(),
        },
        personalBest: {
          mode: outcome.personalBest.mode,
          modeValue: outcome.personalBest.modeValue,
          bestWpm: outcome.personalBest.bestWpm,
          updatedAt: outcome.personalBest.updatedAt.toISOString(),
        },
        isNewPersonalBest: outcome.isNewPersonalBest,
        previousBestWpm: outcome.previousBestWpm,
      },
      {
        status: 201,
        headers: {
          "X-RateLimit-Remaining": String(userRate.remaining),
        },
      }
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      await markTokenConsumed(claims.jti, claims.expiresAt, nowMs);
      return NextResponse.json(
        {
          error: "Test session token has already been used.",
          code: "TOKEN_REPLAYED",
        },
        { status: 409 }
      );
    }

    console.error("Failed to persist test result:", err);
    return NextResponse.json(
      { error: "Failed to save test result." },
      { status: 500 }
    );
  }
}
