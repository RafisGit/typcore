import type { SaveResultPayload } from "./test-config-meta.ts";

export interface TestSessionStartParams {
  mode: string;
  modeValue: string;
  language: string;
  wordStreamHash: string;
}

export interface TokenRecoveryState {
  token: string | null;
  inFlightPromise?: Promise<string | null> | null;
}

export type AcquireTokenOutcome =
  | { ok: true; testToken: string }
  | { ok: false; errorMessage: string; retryable: boolean };

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

/**
 * Ensures a usable `testToken` exists for a completed run.
 * - Uses an already issued or in-flight token first when `!forceRefresh`.
 * - If the initial `/api/tests/start` failed offline/transiently, requests a bounded recovery token
 *   using `recoveryElapsedMs`.
 * - If `forceRefresh` is requested (e.g. expired token), sends `refreshToken` so the server preserves
 *   the original server `startedAt` timestamp.
 */
export async function acquireOrRecoverTestToken(params: {
  tokenState: TokenRecoveryState;
  startParams: TestSessionStartParams;
  recoveryElapsedMs: number;
  forceRefresh?: boolean;
  fetchImpl?: FetchLike;
}): Promise<AcquireTokenOutcome> {
  const {
    tokenState,
    startParams,
    recoveryElapsedMs,
    forceRefresh = false,
    fetchImpl = fetch as FetchLike,
  } = params;

  const priorToken = tokenState.token;

  if (!forceRefresh) {
    if (priorToken) {
      return { ok: true, testToken: priorToken };
    }
    if (tokenState.inFlightPromise) {
      try {
        const awaited = await tokenState.inFlightPromise;
        if (awaited) {
          tokenState.token = awaited;
          return { ok: true, testToken: awaited };
        }
      } catch {
        // Fall through to fresh recovery attempt
      }
    }
  }

  const requestBody: Record<string, unknown> = {
    mode: startParams.mode,
    modeValue: startParams.modeValue,
    language: startParams.language,
    wordStreamHash: startParams.wordStreamHash,
  };

  if (forceRefresh && priorToken) {
    requestBody.refreshToken = priorToken;
  } else {
    requestBody.recoveryElapsedMs = Math.max(
      250,
      Math.round(recoveryElapsedMs)
    );
  }

  try {
    const res = await fetchImpl("/api/tests/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      const retryable = res.status >= 500 || res.status === 429;
      return {
        ok: false,
        retryable,
        errorMessage:
          errBody.error ?? "Unable to verify test session token with server.",
      };
    }

    const data = (await res.json()) as { testToken?: string };
    const nextToken =
      typeof data.testToken === "string" && data.testToken.length > 0
        ? data.testToken
        : null;

    if (!nextToken) {
      return {
        ok: false,
        retryable: true,
        errorMessage: "Server did not return a valid test session token.",
      };
    }

    tokenState.token = nextToken;
    return { ok: true, testToken: nextToken };
  } catch {
    return {
      ok: false,
      retryable: true,
      errorMessage: "Network error while verifying test session token.",
    };
  }
}

export interface SaveApiSuccessData {
  isNewPersonalBest?: boolean;
  previousBestWpm?: number | null;
}

export type SubmitWithRecoveryOutcome =
  | {
      ok: true;
      testToken: string;
      data: SaveApiSuccessData;
    }
  | {
      ok: false;
      retryable: boolean;
      errorMessage: string;
      statusCode?: number;
      errorCode?: string;
    };

/**
 * Acquires or recovers `testToken`, submits `POST /api/results`, and if `/api/results`
 * rejects solely because of an expired/invalid session token (`TEST_SESSION_INVALID`),
 * performs one automatic token refresh & retry while honoring anti-cheat rejections.
 */
export async function submitResultWithTokenRecovery(params: {
  tokenState: TokenRecoveryState;
  startParams: TestSessionStartParams;
  recoveryElapsedMs: number;
  buildPayload: (testToken: string) => SaveResultPayload;
  fetchImpl?: FetchLike;
}): Promise<SubmitWithRecoveryOutcome> {
  const {
    tokenState,
    startParams,
    recoveryElapsedMs,
    buildPayload,
    fetchImpl = fetch as FetchLike,
  } = params;

  const firstAcquire = await acquireOrRecoverTestToken({
    tokenState,
    startParams,
    recoveryElapsedMs,
    forceRefresh: false,
    fetchImpl,
  });

  if (!firstAcquire.ok) {
    return firstAcquire;
  }

  let activeToken = firstAcquire.testToken;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchImpl("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(activeToken)),
      });

      if (res.ok) {
        const data = (await res.json()) as SaveApiSuccessData;
        return { ok: true, testToken: activeToken, data };
      }

      const errBody = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
      };

      if (attempt === 0 && errBody.code === "TEST_SESSION_INVALID") {
        const refreshed = await acquireOrRecoverTestToken({
          tokenState,
          startParams,
          recoveryElapsedMs,
          forceRefresh: true,
          fetchImpl,
        });
        if (!refreshed.ok) {
          return refreshed;
        }
        activeToken = refreshed.testToken;
        continue;
      }

      const permanent =
        res.status === 400 ||
        res.status === 401 ||
        res.status === 403 ||
        res.status === 409 ||
        res.status === 422;

      return {
        ok: false,
        retryable: !permanent,
        statusCode: res.status,
        errorCode: errBody.code,
        errorMessage: errBody.error ?? "Failed to save score.",
      };
    } catch {
      return {
        ok: false,
        retryable: true,
        errorMessage: "Network error while saving score.",
      };
    }
  }

  return {
    ok: false,
    retryable: true,
    errorMessage: "Failed to save score after refreshing session token.",
  };
}
