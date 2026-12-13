import {
  calculateConsistency,
  type CharacterBreakdown,
  type TelemetrySnapshot,
} from "./typing-engine.ts";

export const MAX_ALLOWED_WPM = 260;
export const MAX_ALLOWED_BURST_WPM = 330;
export const MAX_MICRO_BURST_WPM = 360;
export const BURST_WINDOW_INTERVALS = 25;
export const MICRO_BURST_WINDOW_INTERVALS = 10;
export const MAX_ALLOWED_RAW_WPM = 320;
export const MIN_RANKED_KEYSTROKES = 20;
export const MIN_RANKED_DURATION_MS = 1500;
export const TIMED_DURATION_TOLERANCE_LOW_MS = 750;
export const TIMED_DURATION_TOLERANCE_HIGH_MS = 1800;

export interface KeystrokeTimingSummary {
  elapsedMs: number;
  keystrokeCount: number;
  flightMeanMs: number;
  flightStdDevMs: number;
  flightMinMs: number;
  flightMaxMs: number;
  dwellMeanMs: number;
  dwellStdDevMs: number;
  burstMaxWpm: number;
  identicalRatio: number;
}

export interface AntiCheatCheckInput {
  mode: string;
  modeValue: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  charStats: CharacterBreakdown;
  completedWords: number;
  correctSpaces: number;
  correctKeystrokes: number;
  telemetry: readonly TelemetrySnapshot[];
  timingSummary: KeystrokeTimingSummary;
}

export interface RecomputedResultMetrics {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
}

export type AntiCheatVerdict =
  | { ok: true; computed: RecomputedResultMetrics }
  | { ok: false; reason: string };

function meanAndStdDev(values: readonly number[]): {
  mean: number;
  stdDev: number;
} {
  if (values.length === 0) return { mean: 0, stdDev: 0 };
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return {
    mean,
    stdDev: Math.sqrt(variance),
  };
}

function computeMaxRollingBurstWpm(
  safeFlights: readonly number[],
  windowSize: number
): number {
  if (safeFlights.length < windowSize || windowSize <= 0) return 0;
  let maxWpm = 0;
  let rollingSum = 0;
  for (let i = 0; i < safeFlights.length; i++) {
    rollingSum += safeFlights[i];
    if (i >= windowSize) {
      rollingSum -= safeFlights[i - windowSize];
    }
    if (i >= windowSize - 1) {
      const windowMinutes = Math.max(rollingSum, 1) / 60_000;
      const burst = Math.round((windowSize / 5) / windowMinutes);
      if (burst > maxWpm) {
        maxWpm = burst;
      }
    }
  }
  return maxWpm;
}

/**
 * Compresses raw keystroke flight and dwell deltas (in ms) into a compact,
 * tamper-verifiable statistical summary sent with POST /api/results.
 */
export function summarizeKeystrokeTimings(
  flightDeltasMs: readonly number[],
  dwellDeltasMs: readonly number[],
  elapsedMs: number,
  keystrokeCount: number
): KeystrokeTimingSummary {
  const safeFlights = flightDeltasMs.map((d) => Math.max(0, Math.round(d)));
  const safeDwells = dwellDeltasMs.map((d) => Math.max(0, Math.round(d)));

  const flightStats = meanAndStdDev(safeFlights);
  const dwellStats = meanAndStdDev(safeDwells);

  const flightMinMs =
    safeFlights.length > 0 ? Math.min(...safeFlights) : 0;
  const flightMaxMs =
    safeFlights.length > 0 ? Math.max(...safeFlights) : 0;

  // Use widened 25-interval window for human speed bursts so 2-word alternating-hand rolls
  // (up to ~300 WPM briefly) aren't flagged, while still flagging any >=10-interval sub-33ms
  // macro burst (>360 WPM) that an attacker might pad with artificial pauses.
  let burstMaxWpm = 0;
  if (safeFlights.length >= BURST_WINDOW_INTERVALS) {
    const macroBurst = computeMaxRollingBurstWpm(
      safeFlights,
      BURST_WINDOW_INTERVALS
    );
    const microBurst = computeMaxRollingBurstWpm(
      safeFlights,
      MICRO_BURST_WINDOW_INTERVALS
    );
    burstMaxWpm =
      microBurst > MAX_MICRO_BURST_WPM
        ? Math.max(macroBurst, microBurst)
        : macroBurst;
  } else if (safeFlights.length >= MICRO_BURST_WINDOW_INTERVALS) {
    burstMaxWpm = computeMaxRollingBurstWpm(
      safeFlights,
      MICRO_BURST_WINDOW_INTERVALS
    );
  } else if (safeFlights.length >= 4 && elapsedMs > 0) {
    const sum = safeFlights.reduce((a, b) => a + b, 0);
    const windowMinutes = Math.max(sum, 1) / 60_000;
    burstMaxWpm = Math.round((safeFlights.length / 5) / windowMinutes);
  }

  // Detect robotic uniform intervals (fraction matching mode bucket within ±1ms)
  let identicalRatio = 0;
  if (safeFlights.length >= 4) {
    const counts = new Map<number, number>();
    let maxBucket = 0;
    for (const delta of safeFlights) {
      const bucket = Math.round(delta / 2) * 2;
      const count = (counts.get(bucket) ?? 0) + 1;
      counts.set(bucket, count);
      if (count > maxBucket) maxBucket = count;
    }
    identicalRatio = Number((maxBucket / safeFlights.length).toFixed(3));
  }

  return {
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    keystrokeCount: Math.max(0, Math.round(keystrokeCount)),
    flightMeanMs: Number(flightStats.mean.toFixed(2)),
    flightStdDevMs: Number(flightStats.stdDev.toFixed(2)),
    flightMinMs,
    flightMaxMs,
    dwellMeanMs: Number(dwellStats.mean.toFixed(2)),
    dwellStdDevMs: Number(dwellStats.stdDev.toFixed(2)),
    burstMaxWpm,
    identicalRatio,
  };
}

/**
 * Recomputes WPM, Raw WPM, Accuracy, and Consistency server-side from submitted
 * character/keystroke/telemetry data and rejects timing spoofing, impossible bursts,
 * robotic intervals, and tampered metrics.
 */
export function validateAntiCheat(
  input: AntiCheatCheckInput
): AntiCheatVerdict {
  const {
    mode,
    modeValue,
    wpm,
    rawWpm,
    accuracy,
    consistency,
    charStats,
    completedWords,
    correctSpaces,
    correctKeystrokes,
    telemetry,
    timingSummary,
  } = input;
  const elapsedMs = timingSummary.elapsedMs;

  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || elapsedMs > 3_600_000) {
    return { ok: false, reason: "Invalid test duration." };
  }

  const isRankedMode = mode === "time" || mode === "words";
  if (isRankedMode) {
    if (timingSummary.keystrokeCount < MIN_RANKED_KEYSTROKES) {
      return {
        ok: false,
        reason: `Ranked test submissions require at least ${MIN_RANKED_KEYSTROKES} keystrokes.`,
      };
    }
    if (elapsedMs < MIN_RANKED_DURATION_MS) {
      return {
        ok: false,
        reason: `Ranked test duration must be at least ${MIN_RANKED_DURATION_MS}ms.`,
      };
    }
  } else if (elapsedMs < 500 && wpm > 0) {
    return {
      ok: false,
      reason: "Test completed impossibly fast.",
    };
  }

  // Verify timed mode elapsedMs matches the configured countdown duration
  if (mode === "time") {
    const expectedMs = Number(modeValue) * 1000;
    if (!Number.isFinite(expectedMs) || expectedMs <= 0) {
      return { ok: false, reason: "Invalid timed mode duration." };
    }
    if (
      elapsedMs < expectedMs - TIMED_DURATION_TOLERANCE_LOW_MS ||
      elapsedMs > expectedMs + TIMED_DURATION_TOLERANCE_HIGH_MS
    ) {
      return {
        ok: false,
        reason: "Elapsed test duration does not match selected timed mode.",
      };
    }
  } else if (mode === "words") {
    const expectedWords = Number(modeValue);
    if (
      !Number.isFinite(expectedWords) ||
      completedWords < expectedWords
    ) {
      return {
        ok: false,
        reason: "Completed word count does not satisfy selected word mode.",
      };
    }
  }

  const visibleTypedChars =
    charStats.correct + charStats.incorrect + charStats.extra;
  if (timingSummary.keystrokeCount < visibleTypedChars) {
    return {
      ok: false,
      reason: "Keystroke count is inconsistent with submitted character stats.",
    };
  }

  if (correctKeystrokes > timingSummary.keystrokeCount) {
    return {
      ok: false,
      reason: "Correct keystrokes cannot exceed total keystrokes.",
    };
  }

  if (correctKeystrokes < charStats.correct) {
    return {
      ok: false,
      reason: "Correct keystrokes cannot be lower than correct character count.",
    };
  }

  if (correctSpaces > completedWords) {
    return {
      ok: false,
      reason: "Correct space count exceeds completed words.",
    };
  }

  // Validate per-second telemetry series ordering and bounds
  let prevSec = -1;
  for (const snap of telemetry) {
    if (
      !Number.isFinite(snap.second) ||
      snap.second <= prevSec ||
      snap.second > elapsedMs / 1000 + 2
    ) {
      return { ok: false, reason: "Invalid telemetry timeline sequence." };
    }
    if (snap.wpm > MAX_ALLOWED_WPM || snap.rawWpm > MAX_ALLOWED_RAW_WPM + 40) {
      return {
        ok: false,
        reason: "Per-second telemetry exceeds maximum human speed bounds.",
      };
    }
    prevSec = snap.second;
  }

  if (mode === "time") {
    const expectedSeconds = Number(modeValue);
    const fullSecCount = telemetry.filter((s) => Number.isInteger(s.second)).length;
    if (fullSecCount < expectedSeconds) {
      return {
        ok: false,
        reason: "Incomplete per-second telemetry for timed mode.",
      };
    }
  }

  // Server-side authoritative recomputation of Net WPM, Raw WPM, Accuracy, Consistency
  const minutes = Math.max(elapsedMs, 1) / 60_000;
  const computedCorrectCharsForWpm = charStats.correct + correctSpaces;
  const computedRawCharsForWpm = Math.max(
    timingSummary.keystrokeCount,
    visibleTypedChars + correctSpaces
  );

  const computedNetWpm = Math.max(
    0,
    Math.round(computedCorrectCharsForWpm / 5 / minutes)
  );
  const computedRawWpm = Math.max(
    0,
    Math.round(computedRawCharsForWpm / 5 / minutes)
  );
  const computedAccuracy =
    timingSummary.keystrokeCount > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              (correctKeystrokes / timingSummary.keystrokeCount) * 100
            )
          )
        )
      : 0;
  const computedConsistency = calculateConsistency(telemetry);

  if (Math.abs(wpm - computedNetWpm) > 1) {
    return {
      ok: false,
      reason:
        "Submitted WPM does not match recomputed character stats and elapsed duration.",
    };
  }

  if (Math.abs(rawWpm - computedRawWpm) > 1) {
    return {
      ok: false,
      reason:
        "Submitted Raw WPM does not match recomputed keystroke count and duration.",
    };
  }

  if (Math.abs(accuracy - computedAccuracy) > 1) {
    return {
      ok: false,
      reason: "Submitted Accuracy does not match keystroke statistics.",
    };
  }

  if (telemetry.length > 0 && Math.abs(consistency - computedConsistency) > 1) {
    return {
      ok: false,
      reason: "Submitted Consistency does not match telemetry variance.",
    };
  }

  if (telemetry.length >= 2) {
    const lastSnap = telemetry[telemetry.length - 1];
    const allowedDelta = Math.max(25, Math.round(computedNetWpm * 0.25));
    if (Math.abs(lastSnap.wpm - computedNetWpm) > allowedDelta) {
      return {
        ok: false,
        reason: "Telemetry progression is inconsistent with final WPM.",
      };
    }
  }

  if (computedNetWpm > MAX_ALLOWED_WPM || computedRawWpm > MAX_ALLOWED_RAW_WPM) {
    return {
      ok: false,
      reason: `WPM exceeds maximum verified human threshold (${MAX_ALLOWED_WPM} WPM).`,
    };
  }

  if (timingSummary.burstMaxWpm > MAX_ALLOWED_BURST_WPM) {
    return {
      ok: false,
      reason: `Keystroke burst speed (${timingSummary.burstMaxWpm} WPM) exceeds ${MAX_ALLOWED_BURST_WPM} WPM limit.`,
    };
  }

  if (computedRawWpm + 2 < computedNetWpm) {
    return {
      ok: false,
      reason: "Raw WPM cannot be lower than Net WPM.",
    };
  }

  // Human timing variance checks (always enforced for ranked runs and any >=10 keystroke run)
  if (isRankedMode || timingSummary.keystrokeCount >= 10) {
    if (timingSummary.flightMeanMs < 20) {
      return {
        ok: false,
        reason: "Average keystroke flight interval is below human minimum.",
      };
    }
    if (timingSummary.flightStdDevMs < 5) {
      return {
        ok: false,
        reason:
          "Keystroke timing exhibits robotic uniformity (insufficient variance).",
      };
    }
    if (timingSummary.identicalRatio > 0.85) {
      return {
        ok: false,
        reason:
          "Keystroke intervals show automated repetition (excessive identical timing).",
      };
    }
  }

  return {
    ok: true,
    computed: {
      wpm: computedNetWpm,
      rawWpm: computedRawWpm,
      accuracy: computedAccuracy,
      consistency: computedConsistency,
    },
  };
}
