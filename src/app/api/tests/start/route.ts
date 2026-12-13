import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getSafeSessionUser } from "@/auth";
import { buildRequestClientBucket, checkRateLimit } from "@/lib/rate-limit";
import { isAllowedModeAndValue } from "@/lib/results-service";
import { issueSignedTestSessionToken } from "@/lib/test-session";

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

  const issued = issueSignedTestSessionToken({
    userId: sessionUser?.id ?? null,
    mode,
    modeValue,
    language,
    wordStreamHash,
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
