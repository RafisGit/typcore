import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getSafeSessionUser } from "@/auth";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { buildRequestClientBucket, checkRateLimit } from "@/lib/rate-limit";
import { isAllowedModeAndValue } from "@/lib/results-service";
import {
  hashTestToken,
  isTokenConsumed,
  issueSignedTestSessionToken,
  markTokenConsumed,
  validateRecoveryElapsedMs,
  verifySignedTestSessionTokenForRefresh,
} from "@/lib/test-session";

function hasAuthSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some(
    (c) =>
      c.name.startsWith("authjs.session-token") ||
      c.name.startsWith("__Secure-authjs.session-token") ||
      c.name.startsWith("next-auth.session-token") ||
      c.name.startsWith("__Secure-next-auth.session-token")
  );
}

export async function POST(request: NextRequest) {
  const sessionUser = hasAuthSessionCookie(request)
    ? await getSafeSessionUser()
    : null;
  const clientBucket = buildRequestClientBucket("tests:start", request);

  const checks = [checkRateLimit(clientBucket, 60, 60_000)];
  if (sessionUser) {
    checks.push(checkRateLimit(`tests:start:user:${sessionUser.id}`, 45, 60_000));
  }
  const rateResults = await Promise.all(checks);
  const blocked = rateResults.find((r) => !r.allowed);
  if (blocked) {
    return NextResponse.json(
      { error: "Too many test sessions started. Please wait a moment." },
      {
        status: 429,
        headers: {
          "Retry-After": String(blocked.retryAfterSeconds),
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

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const raw = body as Record<string, unknown>;
  const mode = typeof raw.mode === "string" ? raw.mode : "";
  const modeValue =
    typeof raw.modeValue === "string" ? raw.modeValue.trim() : "";
  const language =
    typeof raw.language === "string" ? raw.language.trim() : "";
  const wordStreamHash =
    typeof raw.wordStreamHash === "string" ? raw.wordStreamHash.trim() : "";

  if (!isAllowedModeAndValue(mode, modeValue, language)) {
    return NextResponse.json(
      { error: "Unsupported test mode configuration." },
      { status: 400 }
    );
  }

  if (!/^[a-f0-9]{16,128}$/.test(wordStreamHash)) {
    return NextResponse.json(
      { error: "Invalid wordStreamHash." },
      { status: 400 }
    );
  }

  const nowMs = Date.now();
  const refreshToken =
    typeof raw.refreshToken === "string" ? raw.refreshToken.trim() : "";

  if (refreshToken.length > 0) {
    const check = verifySignedTestSessionTokenForRefresh(refreshToken, nowMs);
    if (!check.ok) {
      return NextResponse.json({ error: check.reason }, { status: 422 });
    }

    const oldClaims = check.claims;
    if (
      oldClaims.mode !== mode ||
      oldClaims.modeValue !== modeValue ||
      oldClaims.language !== language ||
      oldClaims.wordStreamHash !== wordStreamHash
    ) {
      return NextResponse.json(
        { error: "Refresh token parameters do not match test session." },
        { status: 422 }
      );
    }

    if (
      oldClaims.userId &&
      sessionUser &&
      oldClaims.userId !== sessionUser.id
    ) {
      return NextResponse.json(
        { error: "Refresh token belongs to a different user." },
        { status: 403 }
      );
    }
    if (oldClaims.userId && !sessionUser) {
      return NextResponse.json(
        { error: "Authentication required to refresh this session token." },
        { status: 401 }
      );
    }

    if (await isTokenConsumed(oldClaims.jti, nowMs)) {
      return NextResponse.json(
        { error: "Test session token has already been used." },
        { status: 409 }
      );
    }

    const oldTokenHash = hashTestToken(oldClaims.jti);
    if (isDatabaseConfigured()) {
      try {
        await prisma.consumedTestToken.create({
          data: {
            tokenHash: oldTokenHash,
            userId: sessionUser?.id ?? oldClaims.userId ?? null,
            expiresAt: new Date(
              Math.max(nowMs + 60_000, oldClaims.expiresAt + 60_000)
            ),
          },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          await markTokenConsumed(oldClaims.jti, oldClaims.expiresAt, nowMs);
          return NextResponse.json(
            { error: "Test session token has already been used." },
            { status: 409 }
          );
        }
      }
    }

    await markTokenConsumed(
      oldClaims.jti,
      Math.max(nowMs + 60_000, oldClaims.expiresAt + 60_000),
      nowMs
    );

    const issued = issueSignedTestSessionToken({
      userId: sessionUser?.id ?? oldClaims.userId ?? null,
      mode,
      modeValue,
      language,
      wordStreamHash,
      nowMs,
      startedAtMs: oldClaims.startedAt,
    });

    return NextResponse.json(
      {
        testToken: issued.testToken,
        startedAt: issued.startedAt,
        expiresAt: issued.expiresAt,
      },
      { status: 201 }
    );
  }

  let startedAtMs: number | undefined;
  if (raw.recoveryElapsedMs !== undefined) {
    const recoveryChecks = [
      checkRateLimit(`${clientBucket}:recover`, 8, 10 * 60_000),
    ];
    if (sessionUser) {
      recoveryChecks.push(
        checkRateLimit(`tests:recover:user:${sessionUser.id}`, 8, 10 * 60_000)
      );
    }
    const recoveryLimits = await Promise.all(recoveryChecks);
    const recoveryBlocked = recoveryLimits.find((r) => !r.allowed);
    if (recoveryBlocked) {
      return NextResponse.json(
        { error: "Too many session recovery attempts. Please wait a moment." },
        {
          status: 429,
          headers: {
            "Retry-After": String(recoveryBlocked.retryAfterSeconds),
          },
        }
      );
    }

    const safeElapsed = validateRecoveryElapsedMs(
      mode,
      modeValue,
      raw.recoveryElapsedMs
    );
    if (safeElapsed === null) {
      return NextResponse.json(
        { error: "Invalid elapsed duration for session recovery." },
        { status: 422 }
      );
    }
    startedAtMs = nowMs - safeElapsed;
  }

  const issued = issueSignedTestSessionToken({
    userId: sessionUser?.id ?? null,
    mode,
    modeValue,
    language,
    wordStreamHash,
    nowMs,
    startedAtMs,
  });

  return NextResponse.json(
    {
      testToken: issued.testToken,
      startedAt: issued.startedAt,
      expiresAt: issued.expiresAt,
    },
    { status: 201 }
  );
}
