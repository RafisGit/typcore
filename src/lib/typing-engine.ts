import type { QuoteLengthFilter } from "./quotes.ts";
import type { WordLanguage } from "./test-config-meta.ts";

export type CharState =
  | "untyped"
  | "correct"
  | "incorrect"
  | "extra"
  | "missed";

export type TestMode = "time" | "words" | "quote" | "custom";
export type TimedOption = 15 | 30 | 60;
export type WordCountOption = 10 | 25 | 50;

export interface TestConfig {
  mode: TestMode;
  timeSeconds: TimedOption;
  wordCount: WordCountOption;
  punctuation: boolean;
  numbers: boolean;
  quoteLength: QuoteLengthFilter;
  language?: WordLanguage;
}

export const TIMED_OPTIONS: readonly TimedOption[] = [15, 30, 60];
export const WORD_COUNT_OPTIONS: readonly WordCountOption[] = [10, 25, 50];
export const TIMED_INITIAL_WORDS = 100;
export const TIMED_APPEND_THRESHOLD = 25;
export const TIMED_APPEND_BATCH = 50;
export const MAX_EXTRA_CHARS = 15;

export interface CharacterToken {
  char: string;
  state: CharState;
}

export interface CharacterBreakdown {
  correct: number;
  incorrect: number;
  extra: number;
  missed: number;
}

export interface TelemetrySnapshot {
  second: number;
  wpm: number;
  rawWpm: number;
  errorsCount: number;
}

export interface TestResultMeta {
  quoteAuthor?: string;
  quoteId?: string;
  telemetry?: TelemetrySnapshot[];
}

export interface TestResult {
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  elapsedMs: number;
  elapsedSeconds: number;
  correctCharsForWpm: number;
  rawCharsForWpm: number;
  correctSpaces: number;
  correctKeystrokes: number;
  characters: CharacterBreakdown;
  config: TestConfig;
  completedWords: number;
  telemetry: TelemetrySnapshot[];
  quoteAuthor?: string;
  quoteId?: string;
}

export interface TypingEngineState {
  words: string[];
  typedWords: string[];
  currentWordIndex: number;
  totalKeystrokes: number;
  correctKeystrokes: number;
}

export type KeyInputAction =
  | { type: "char"; char: string }
  | { type: "space" }
  | { type: "backspace"; wholeWord: boolean };

export interface EngineStepOutcome {
  startedTest: boolean;
  completedTest: boolean;
  hadError: boolean;
  affectedWordIndices: number[];
}

export function isFiniteWordMode(mode: TestMode): boolean {
  return mode === "words" || mode === "quote" || mode === "custom";
}

export function createEngineState(words: string[]): TypingEngineState {
  return {
    words: [...words],
    typedWords: Array.from({ length: words.length }, () => ""),
    currentWordIndex: 0,
    totalKeystrokes: 0,
    correctKeystrokes: 0,
  };
}

export interface WordTypoInfo {
  /** 0-based index of the first diverging character in the word */
  index: number;
  /** 1-based human-readable character position in the word */
  position: number;
  /** Expected character at `index`, or null when extra characters extend past target length */
  expectedChar: string | null;
  /** Actual typed character at `index` */
  actualChar: string;
  /** Total mismatched + extra character positions currently in the word */
  errorCount: number;
  /** True when typed matches target cleanly up to target.length and only has extra chars */
  isExtraOnly: boolean;
}

/**
 * Finds the first character index where `typed` diverges from `target`,
 * returning position metadata and total mismatch count for active word highlighting.
 */
export function findFirstTypoInWord(
  target: string,
  typed: string
): WordTypoInfo | null {
  if (!typed) return null;

  const overlap = Math.min(target.length, typed.length);
  let firstMismatchIdx = -1;
  let mismatchCount = 0;

  for (let i = 0; i < overlap; i++) {
    if (typed[i] !== target[i]) {
      if (firstMismatchIdx === -1) {
        firstMismatchIdx = i;
      }
      mismatchCount += 1;
    }
  }

  const extraCount = Math.max(0, typed.length - target.length);
  if (mismatchCount === 0 && extraCount === 0) {
    return null;
  }

  if (firstMismatchIdx !== -1) {
    return {
      index: firstMismatchIdx,
      position: firstMismatchIdx + 1,
      expectedChar: target[firstMismatchIdx] ?? null,
      actualChar: typed[firstMismatchIdx] ?? "",
      errorCount: mismatchCount + extraCount,
      isExtraOnly: false,
    };
  }

  return {
    index: target.length,
    position: target.length + 1,
    expectedChar: null,
    actualChar: typed[target.length] ?? "",
    errorCount: extraCount,
    isExtraOnly: true,
  };
}

/**
 * Evaluates a word into renderable character tokens with exact states.
 */
export function getWordCharacterTokens(
  target: string,
  typed: string,
  isSubmitted: boolean
): { tokens: CharacterToken[]; hasError: boolean } {
  const tokens: CharacterToken[] = [];
  let hasError = false;

  for (let i = 0; i < target.length; i++) {
    if (i < typed.length) {
      const isMatch = typed[i] === target[i];
      if (!isMatch) hasError = true;
      tokens.push({
        char: target[i],
        state: isMatch ? "correct" : "incorrect",
      });
    } else {
      const state: CharState = isSubmitted ? "missed" : "untyped";
      if (isSubmitted) hasError = true;
      tokens.push({
        char: target[i],
        state,
      });
    }
  }

  for (let i = target.length; i < typed.length; i++) {
    hasError = true;
    tokens.push({
      char: typed[i],
      state: "extra",
    });
  }

  return { tokens, hasError };
}

/**
 * Applies a single user input action directly to the mutable ref-held typing state.
 * Mutates in-place for zero-allocation keystroke performance.
 */
export function applyInputAction(
  state: TypingEngineState,
  action: KeyInputAction,
  mode: TestMode
): EngineStepOutcome {
  const idx = state.currentWordIndex;
  if (idx >= state.words.length) {
    return {
      startedTest: false,
      completedTest: false,
      hadError: false,
      affectedWordIndices: [],
    };
  }

  const target = state.words[idx];
  const typed = state.typedWords[idx] ?? "";
  const finiteMode = isFiniteWordMode(mode);

  if (action.type === "char") {
    const maxLen = target.length + MAX_EXTRA_CHARS;
    if (typed.length >= maxLen) {
      return {
        startedTest: false,
        completedTest: false,
        hadError: true,
        affectedWordIndices: [],
      };
    }

    const charIndex = typed.length;
    const nextTyped = typed + action.char;
    state.typedWords[idx] = nextTyped;
    state.totalKeystrokes += 1;

    const isCorrectChar =
      charIndex < target.length && action.char === target[charIndex];
    if (isCorrectChar) {
      state.correctKeystrokes += 1;
    }

    const isLastWord = idx === state.words.length - 1;
    const completedTest =
      finiteMode && isLastWord && nextTyped === target;

    return {
      startedTest: true,
      completedTest,
      hadError: !isCorrectChar,
      affectedWordIndices: [idx],
    };
  }

  if (action.type === "space") {
    // Prevent accidentally skipping an untouched word on leading space.
    if (typed.length === 0) {
      return {
        startedTest: false,
        completedTest: false,
        hadError: false,
        affectedWordIndices: [],
      };
    }

    state.totalKeystrokes += 1;
    state.correctKeystrokes += 1;

    const isLastWord = idx === state.words.length - 1;
    if (finiteMode && isLastWord) {
      state.currentWordIndex = idx + 1;
      return {
        startedTest: false,
        completedTest: true,
        hadError: false,
        affectedWordIndices: [idx],
      };
    }

    state.currentWordIndex = idx + 1;
    return {
      startedTest: false,
      completedTest: false,
      hadError: false,
      affectedWordIndices: [idx, idx + 1],
    };
  }

  // Backspace (single character or whole word via Ctrl+Backspace / Alt+Backspace)
  if (typed.length > 0) {
    const nextTyped = action.wholeWord ? "" : typed.slice(0, -1);
    state.typedWords[idx] = nextTyped;
    const isLastWord = idx === state.words.length - 1;
    const completedTest =
      finiteMode && isLastWord && nextTyped === target;
    return {
      startedTest: false,
      completedTest,
      hadError: false,
      affectedWordIndices: [idx],
    };
  }

  // Jump back to the previous word only if it was not cleanly completed.
  if (idx > 0) {
    const prevIdx = idx - 1;
    const prevTarget = state.words[prevIdx];
    const prevTyped = state.typedWords[prevIdx] ?? "";
    if (prevTyped !== prevTarget) {
      state.currentWordIndex = prevIdx;
      if (action.wholeWord) {
        state.typedWords[prevIdx] = "";
      }
      return {
        startedTest: false,
        completedTest: false,
        hadError: false,
        affectedWordIndices: [prevIdx, idx],
      };
    }
  }

  return {
    startedTest: false,
    completedTest: false,
    hadError: false,
    affectedWordIndices: [],
  };
}

/**
 * Counts currently accurate characters (including valid spaces after error-free words)
 * for live telemetry snapshots and final Net WPM scoring.
 */
export function countCorrectCharsForWpm(
  state: TypingEngineState,
  mode: TestMode
): number {
  let correct = 0;
  let correctSpaces = 0;
  const limit = Math.min(state.currentWordIndex + 1, state.words.length);
  const finiteMode = isFiniteWordMode(mode);

  for (let i = 0; i < limit; i++) {
    const target = state.words[i];
    const typed = state.typedWords[i] ?? "";
    if (i === state.currentWordIndex && typed.length === 0) {
      continue;
    }

    const isSubmitted = i < state.currentWordIndex;
    const { tokens, hasError } = getWordCharacterTokens(
      target,
      typed,
      isSubmitted
    );

    for (const token of tokens) {
      if (token.state === "correct") correct += 1;
    }

    const canHaveTrailingSpace = !finiteMode || i < state.words.length - 1;
    if (isSubmitted && !hasError && canHaveTrailingSpace) {
      correctSpaces += 1;
    }
  }

  return correct + correctSpaces;
}

/**
 * Calculates Consistency % from the coefficient of variation (CV = stdDev / mean)
 * of per-second raw WPM snapshots.
 */
export function calculateConsistency(
  snapshots: readonly TelemetrySnapshot[]
): number {
  if (snapshots.length === 0) return 0;

  const fullSecondBuckets = snapshots.filter((s) => Number.isInteger(s.second));
  const series =
    fullSecondBuckets.length >= 2
      ? fullSecondBuckets.map((s) => s.rawWpm)
      : snapshots.map((s) => s.rawWpm);

  if (series.length === 1) {
    return series[0] > 0 ? 100 : 0;
  }

  const mean = series.reduce((acc, v) => acc + v, 0) / series.length;
  if (mean <= 0) return 0;

  const variance =
    series.reduce((acc, v) => acc + (v - mean) ** 2, 0) / series.length;
  const cv = Math.sqrt(variance) / mean;

  return Math.max(0, Math.min(100, Math.round((1 - cv) * 100)));
}

/**
 * Computes Net WPM ((correctChars / 5) / minutes), Raw WPM, Accuracy %,
 * Consistency %, and the exact character breakdown from the final state.
 */
export function calculateTestResult(
  state: TypingEngineState,
  elapsedMs: number,
  config: TestConfig,
  meta: TestResultMeta = {}
): TestResult {
  const safeElapsedMs = Math.max(elapsedMs, 1);
  const minutes = safeElapsedMs / 60_000;
  const elapsedSeconds = Number((safeElapsedMs / 1000).toFixed(1));
  const finiteMode = isFiniteWordMode(config.mode);

  let correct = 0;
  let incorrect = 0;
  let extra = 0;
  let missed = 0;
  let correctSpaces = 0;
  let completedWords = 0;

  const limit = Math.min(state.currentWordIndex + 1, state.words.length);

  for (let i = 0; i < limit; i++) {
    const target = state.words[i];
    const typed = state.typedWords[i] ?? "";
    const isCurrentUnfinishedWord = i === state.currentWordIndex;

    if (isCurrentUnfinishedWord && typed.length === 0) {
      continue;
    }

    const isSubmitted = i < state.currentWordIndex;
    const isFinishedWordInFiniteMode =
      finiteMode &&
      i === state.words.length - 1 &&
      typed === target;

    if (isSubmitted || isFinishedWordInFiniteMode) {
      completedWords += 1;
    }

    const { tokens, hasError } = getWordCharacterTokens(
      target,
      typed,
      isSubmitted
    );

    for (const token of tokens) {
      if (token.state === "correct") correct += 1;
      else if (token.state === "incorrect") incorrect += 1;
      else if (token.state === "extra") extra += 1;
      else if (token.state === "missed") missed += 1;
    }

    const canHaveTrailingSpace = !finiteMode || i < state.words.length - 1;
    if (isSubmitted && !hasError && canHaveTrailingSpace) {
      correctSpaces += 1;
    }
  }

  const correctCharsForWpm = correct + correctSpaces;
  const rawCharsForWpm = Math.max(
    state.totalKeystrokes,
    correct + incorrect + extra + correctSpaces
  );

  const netWpm = Math.max(0, Math.round(correctCharsForWpm / 5 / minutes));
  const rawWpm = Math.max(0, Math.round(rawCharsForWpm / 5 / minutes));
  const accuracy =
    state.totalKeystrokes > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((state.correctKeystrokes / state.totalKeystrokes) * 100)
          )
        )
      : 0;

  const telemetry = meta.telemetry ? [...meta.telemetry] : [];
  const consistency = calculateConsistency(telemetry);

  return {
    netWpm,
    rawWpm,
    accuracy,
    consistency,
    elapsedMs: Math.round(safeElapsedMs),
    elapsedSeconds,
    correctCharsForWpm,
    rawCharsForWpm,
    correctSpaces,
    correctKeystrokes: state.correctKeystrokes,
    characters: {
      correct,
      incorrect,
      extra,
      missed,
    },
    config,
    completedWords,
    telemetry,
    quoteAuthor: meta.quoteAuthor,
    quoteId: meta.quoteId,
  };
}
