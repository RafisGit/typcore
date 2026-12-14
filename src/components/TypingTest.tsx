"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { AuthUserSummary, ConfiguredOAuthProviders } from "@/auth";
import {
  summarizeKeystrokeTimings,
  type KeystrokeTimingSummary,
} from "@/lib/anti-cheat";
import {
  HIDDEN_INPUT_SENTINEL,
  classifyBeforeInput,
  classifyInputChange,
  extractCommittedInputText,
  keyboardEventToAction,
} from "@/lib/input-bridge";
import {
  acquireOrRecoverTestToken,
  submitResultWithTokenRecovery,
  type TestSessionStartParams,
} from "@/lib/test-token-recovery";
import {
  isMilestoneUnlockEligibleResult,
  isMilestoneUnlockEligibleSavedRun,
} from "@/lib/themes";
import { computeWordStreamHash } from "@/lib/word-hash";
import { computeViewportScrollState } from "@/lib/viewport-scroll";
import {
  formatWordLanguageDisplay,
  getLanguageLabelForConfig,
  getModeValueForConfig,
  type QuoteLengthFilter,
  type SaveResultPayload,
  type WordLanguage,
} from "@/lib/test-config-meta";
import { getRandomQuote, quoteToWords, type QuoteEntry } from "@/lib/quotes";
import { soundEngine } from "@/lib/sound";
import { generateWords, parseCustomText } from "@/lib/words";
import {
  TIMED_APPEND_BATCH,
  TIMED_APPEND_THRESHOLD,
  TIMED_INITIAL_WORDS,
  applyInputAction,
  calculateTestResult,
  countCorrectCharsForWpm,
  createEngineState,
  getWordCharacterTokens,
  isFiniteWordMode,
  type KeyInputAction,
  type TelemetrySnapshot,
  type TestConfig,
  type TestMode,
  type TestResult,
  type TimedOption,
  type TypingEngineState,
  type WordCountOption,
} from "@/lib/typing-engine";
import { AdSlot } from "./AdSlot";
import { HeaderUserMenu } from "./AuthButtons";
import { ModeBar } from "./ModeBar";
import type { ResultSaveStatus } from "./ResultsView";
import { SoundSwitcher } from "./SoundSwitcher";
import { useTheme } from "./ThemeProvider";
import { ThemeSwitcher } from "./ThemeSwitcher";

const ResultsView = dynamic(
  () => import("./ResultsView").then((mod) => mod.ResultsView),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-4">
        <div className="h-44 w-full animate-pulse rounded-2xl bg-bg-card" />
        <div className="h-[250px] w-full animate-pulse rounded-2xl bg-bg-card" />
      </div>
    ),
  }
);

const CustomTextModal = dynamic(
  () => import("./CustomTextModal").then((mod) => mod.CustomTextModal),
  { ssr: false }
);

const QuoteBrowserModal = dynamic(
  () => import("./QuoteBrowserModal").then((mod) => mod.QuoteBrowserModal),
  { ssr: false }
);

type TestStatus = "idle" | "running" | "finished";

interface TimingCaptureMeta {
  code: string;
  isRepeat: boolean;
  recordTiming: boolean;
}

const PENDING_GUEST_RESULT_KEY = "typcore-pending-result";

interface GuestPendingOutcome {
  ok: boolean;
  retryable: boolean;
  message: string;
}

const inFlightGuestSaves = new Map<string, Promise<GuestPendingOutcome>>();

function syncHiddenInputSentinel(el: HTMLInputElement | null): void {
  if (!el) return;
  el.value = HIDDEN_INPUT_SENTINEL;
  try {
    el.setSelectionRange(
      HIDDEN_INPUT_SENTINEL.length,
      HIDDEN_INPUT_SENTINEL.length
    );
  } catch {
    // Ignore selection errors if detached or unsupported
  }
}

interface TypingTestProps {
  initialWords: string[];
  sessionUser?: AuthUserSummary | null;
  oauthProviders?: ConfiguredOAuthProviders;
}

interface WordItemProps {
  word: string;
  index: number;
  registerRef: (index: number, el: HTMLDivElement | null) => void;
}

const WordItem = memo(function WordItem({
  word,
  index,
  registerRef,
}: WordItemProps) {
  return (
    <div
      ref={(el) => registerRef(index, el)}
      data-word-index={index}
      data-active={index === 0 ? "true" : "false"}
      data-error="false"
      className="word flex max-w-full flex-wrap items-center rounded-[2px]"
    >
      {word.split("").map((char, charIdx) => (
        <span key={charIdx} className="char leading-[1.35]" data-state="untyped">
          {char}
        </span>
      ))}
    </div>
  );
});

interface LiveCounterProps {
  sessionId: number;
  initialPrimaryText: string;
  showElapsedSecondary: boolean;
  primaryRef: React.RefObject<HTMLSpanElement | null>;
  secondaryRef: React.RefObject<HTMLSpanElement | null>;
}

const LiveCounter = memo(function LiveCounter({
  sessionId,
  initialPrimaryText,
  showElapsedSecondary,
  primaryRef,
  secondaryRef,
}: LiveCounterProps) {
  return (
    <div
      key={sessionId}
      className="flex w-full items-baseline justify-between font-mono tabular-nums"
    >
      <span
        ref={primaryRef}
        data-testid="live-counter"
        className="text-2xl font-medium sm:text-[1.65rem]"
      >
        {initialPrimaryText}
      </span>
      {showElapsedSecondary && (
        <span
          ref={secondaryRef}
          data-testid="live-elapsed"
          className="text-sm text-text-untyped"
        >
          0.0s
        </span>
      )}
    </div>
  );
});

const TypingCaret = memo(function TypingCaret({
  sessionId,
  caretRef,
}: {
  sessionId: number;
  caretRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      key={sessionId}
      ref={caretRef}
      aria-hidden="true"
      data-testid="typing-caret"
      className="caret-gliding caret-idle pointer-events-none absolute left-0 top-0 z-10 h-[35px] w-[2.5px] rounded-full sm:h-[39px]"
    />
  );
});

const DEFAULT_CONFIG: TestConfig = {
  mode: "time",
  timeSeconds: 30,
  wordCount: 25,
  punctuation: false,
  numbers: false,
  quoteLength: "all",
  language: "english_200",
};

const DEFAULT_CUSTOM_TEXT =
  "const compose = (...fns) => (x) => fns.reduceRight((v, f) => f(v), x);";

function buildSessionWords(
  config: TestConfig,
  customText: string,
  previousQuoteId?: string,
  explicitQuote?: QuoteEntry | null
): { words: string[]; quote: QuoteEntry | null } {
  if (config.mode === "quote") {
    const quote =
      explicitQuote ?? getRandomQuote(config.quoteLength, previousQuoteId);
    return { words: quoteToWords(quote), quote };
  }

  if (config.mode === "custom") {
    const parsed = parseCustomText(customText);
    return {
      words: parsed.length > 0 ? parsed : parseCustomText(DEFAULT_CUSTOM_TEXT),
      quote: null,
    };
  }

  const count =
    config.mode === "time" ? TIMED_INITIAL_WORDS : config.wordCount;
  return {
    words: generateWords(count, {
      language: config.language ?? "english_200",
      punctuation: config.punctuation,
      numbers: config.numbers,
    }),
    quote: null,
  };
}

function getInitialCounterLabel(config: TestConfig, totalWords: number): string {
  return config.mode === "time"
    ? String(config.timeSeconds)
    : `0/${totalWords}`;
}

function getHeaderBadgeText(config: TestConfig): string {
  if (config.mode === "quote") return `quote · ${config.quoteLength}`;
  if (config.mode === "custom") return "custom text";
  return formatWordLanguageDisplay(getLanguageLabelForConfig(config));
}

export function TypingTest({
  initialWords,
  sessionUser = null,
  oauthProviders = { github: false, google: false },
}: TypingTestProps) {
  const [config, setConfig] = useState<TestConfig>(DEFAULT_CONFIG);
  const [testSession, setTestSession] = useState<{
    id: number;
    words: string[];
    quoteAuthor: string | null;
    quoteId: string | null;
  }>(() => ({
    id: 1,
    words: initialWords,
    quoteAuthor: null,
    quoteId: null,
  }));
  const [status, setStatus] = useState<TestStatus>("idle");
  const [isFocused, setIsFocused] = useState<boolean>(true);
  const [result, setResult] = useState<TestResult | null>(null);
  const [saveStatus, setSaveStatus] = useState<ResultSaveStatus>({
    status: "idle",
  });
  const [pendingBanner, setPendingBanner] = useState<{
    kind: "success" | "error";
    message: string;
    retryable?: boolean;
  } | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);
  const [isQuoteBrowserOpen, setIsQuoteBrowserOpen] = useState<boolean>(false);
  const [customTextDraft, setCustomTextDraft] =
    useState<string>(DEFAULT_CUSTOM_TEXT);

  const { syncAccountBestWpm, recordCompletedTestWpm } = useTheme();

  useEffect(() => {
    syncAccountBestWpm(sessionUser?.bestWpm);
  }, [sessionUser?.bestWpm, syncAccountBestWpm]);

  // Active typing state lives inside refs so keystrokes never trigger full-page React re-renders.
  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wordsInnerRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);
  const livePrimaryRef = useRef<HTMLSpanElement>(null);
  const liveSecondaryRef = useRef<HTMLSpanElement>(null);
  const wordRefs = useRef<(HTMLDivElement | null)[]>([]);

  const engineRef = useRef<TypingEngineState>(createEngineState(initialWords));
  const statusRef = useRef<TestStatus>("idle");
  const configRef = useRef<TestConfig>(DEFAULT_CONFIG);
  const customTextRef = useRef<string>(DEFAULT_CUSTOM_TEXT);
  const isCustomModalOpenRef = useRef<boolean>(false);
  const isQuoteBrowserOpenRef = useRef<boolean>(false);
  const activeQuoteRef = useRef<QuoteEntry | null>(null);
  const focusModeRef = useRef<boolean>(false);
  const lastMouseRef = useRef<{ x: number; y: number } | null>(null);
  const startPerfRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const scrollOffsetRef = useRef<number>(0);
  const lineStepRef = useRef<number>(51);
  const lastDisplayedCounterRef = useRef<string>("");
  const lastDisplayedElapsedRef = useRef<string>("");
  const caretIdleTimerRef = useRef<number | null>(null);
  const blurGraceTimerRef = useRef<number | null>(null);

  // Second-by-second telemetry & anti-cheat keystroke timing refs
  const telemetryRef = useRef<TelemetrySnapshot[]>([]);
  const nextSampleSecondRef = useRef<number>(1);
  const lastSampleKeystrokesRef = useRef<number>(0);
  const lastSampleErrorsRef = useRef<number>(0);
  const totalErrorsRef = useRef<number>(0);
  const lastKeydownPerfRef = useRef<number | null>(null);
  const activeKeydownMapRef = useRef<Map<string, number>>(new Map());
  const flightDeltasRef = useRef<number[]>([]);
  const dwellDeltasRef = useRef<number[]>([]);
  const isComposingRef = useRef<boolean>(false);
  const handledDeleteInBeforeInputRef = useRef<boolean>(false);
  const sessionSeqRef = useRef<number>(1);
  const activeWordStreamHashRef = useRef<string>(
    computeWordStreamHash(initialWords)
  );
  const serverSessionPromiseRef = useRef<Promise<string | null> | null>(null);
  const serverSessionTokenRef = useRef<string | null>(null);
  const lastTimingSummaryRef = useRef<KeystrokeTimingSummary | null>(null);
  const isSubmittingSaveRef = useRef<boolean>(false);

  const registerWordRef = useCallback(
    (index: number, el: HTMLDivElement | null) => {
      wordRefs.current[index] = el;
    },
    []
  );

  const setFocusMode = useCallback((active: boolean) => {
    if (focusModeRef.current === active) return;
    focusModeRef.current = active;
    if (rootRef.current) {
      rootRef.current.dataset.focusMode = active ? "true" : "false";
    }
  }, []);

  const focusInput = useCallback(() => {
    if (
      statusRef.current === "finished" ||
      isCustomModalOpenRef.current ||
      isQuoteBrowserOpenRef.current
    ) {
      return;
    }
    if (blurGraceTimerRef.current !== null) {
      window.clearTimeout(blurGraceTimerRef.current);
      blurGraceTimerRef.current = null;
    }
    const el = inputRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      if (!isComposingRef.current) {
        syncHiddenInputSentinel(el);
      }
    }
    setIsFocused(true);
  }, []);

  const stopTimerLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const markCaretBurst = useCallback(() => {
    const caretEl = caretRef.current;
    if (!caretEl) return;
    caretEl.classList.remove("caret-idle");
    caretEl.classList.add("caret-active");

    if (caretIdleTimerRef.current !== null) {
      window.clearTimeout(caretIdleTimerRef.current);
    }
    caretIdleTimerRef.current = window.setTimeout(() => {
      caretRef.current?.classList.remove("caret-active");
      caretRef.current?.classList.add("caret-idle");
    }, 450);
  }, []);

  const syncWordDom = useCallback((wordIdx: number) => {
    const wordEl = wordRefs.current[wordIdx];
    const engine = engineRef.current;
    if (!wordEl || wordIdx < 0 || wordIdx >= engine.words.length) return;

    const target = engine.words[wordIdx];
    const typed = engine.typedWords[wordIdx] ?? "";
    const isSubmitted = wordIdx < engine.currentWordIndex;

    const { tokens, hasError } = getWordCharacterTokens(
      target,
      typed,
      isSubmitted
    );

    wordEl.dataset.active =
      wordIdx === engine.currentWordIndex ? "true" : "false";
    wordEl.dataset.error = hasError && isSubmitted ? "true" : "false";

    for (let i = 0; i < target.length; i++) {
      const span = wordEl.children[i] as HTMLElement | undefined;
      if (span) {
        span.dataset.state = tokens[i].state;
      }
    }

    while (wordEl.children.length > tokens.length) {
      wordEl.lastElementChild?.remove();
    }

    for (let i = target.length; i < tokens.length; i++) {
      const existing = wordEl.children[i] as HTMLElement | undefined;
      if (existing) {
        if (existing.textContent !== tokens[i].char) {
          existing.textContent = tokens[i].char;
        }
        existing.dataset.state = "extra";
      } else {
        const extraSpan = document.createElement("span");
        extraSpan.className = "char leading-[1.35]";
        extraSpan.dataset.state = "extra";
        extraSpan.textContent = tokens[i].char;
        wordEl.appendChild(extraSpan);
      }
    }
  }, []);

  const updateCaretAndScroll = useCallback(() => {
    const engine = engineRef.current;
    const idx = Math.min(engine.currentWordIndex, engine.words.length - 1);
    const wordEl = wordRefs.current[idx];
    const caretEl = caretRef.current;
    const innerEl = wordsInnerRef.current;
    if (!wordEl || !caretEl || !innerEl) return;

    const typedLen = (engine.typedWords[idx] ?? "").length;
    const spans = wordEl.children;
    if (spans.length === 0) return;

    let x = 0;
    let y = 0;
    let h = 0;

    if (typedLen < spans.length) {
      const targetSpan = spans[typedLen] as HTMLElement;
      x = targetSpan.offsetLeft;
      y = targetSpan.offsetTop;
      h = targetSpan.offsetHeight;
    } else {
      const lastSpan = spans[spans.length - 1] as HTMLElement;
      x = lastSpan.offsetLeft + lastSpan.offsetWidth;
      y = lastSpan.offsetTop;
      h = lastSpan.offsetHeight;
    }

    const firstWord = wordRefs.current[0];
    const firstChar = firstWord?.children[0] as HTMLElement | undefined;
    const baseTop = firstChar?.offsetTop ?? firstWord?.offsetTop ?? 0;
    const singleLineHeight =
      (firstChar && firstChar.offsetHeight > 0 ? firstChar.offsetHeight : 0) ||
      (h > 0 ? h : 39);
    const rowGapFallback = 12;
    let lineStep = singleLineHeight + rowGapFallback;

    let foundNextRow = false;
    for (let i = 1; i < wordRefs.current.length; i++) {
      const el = wordRefs.current[i];
      if (el && el.offsetTop > baseTop + 4) {
        lineStep = el.offsetTop - baseTop;
        foundNextRow = true;
        break;
      }
    }
    if (!foundNextRow && firstWord) {
      for (let c = 1; c < firstWord.children.length; c++) {
        const span = firstWord.children[c] as HTMLElement;
        if (span.offsetTop > baseTop + 4) {
          lineStep = span.offsetTop - baseTop;
          break;
        }
      }
    }
    lineStepRef.current = lineStep;

    const { viewportHeight, scrollOffset } = computeViewportScrollState({
      baseTop,
      lineHeight: singleLineHeight,
      lineStep,
      activeCaretTop: y,
      prevScrollOffset: scrollOffsetRef.current,
    });

    if (viewportRef.current) {
      viewportRef.current.style.height = `${viewportHeight}px`;
    }
    scrollOffsetRef.current = scrollOffset;

    innerEl.style.transform = `translate3d(0, -${scrollOffsetRef.current}px, 0)`;
    caretEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (h > 0) {
      caretEl.style.height = `${h}px`;
    }
  }, []);

  const flushTelemetryThrough = useCallback(
    (elapsedMs: number, includePartialTail: boolean) => {
      const activeConfig = configRef.current;
      const maxFullSecond =
        activeConfig.mode === "time"
          ? activeConfig.timeSeconds
          : Number.POSITIVE_INFINITY;

      while (
        elapsedMs >= nextSampleSecondRef.current * 1000 &&
        nextSampleSecondRef.current <= maxFullSecond
      ) {
        const second = nextSampleSecondRef.current;
        const correctChars = countCorrectCharsForWpm(
          engineRef.current,
          activeConfig.mode
        );
        const wpm = Math.max(
          0,
          Math.round(correctChars / 5 / (second / 60))
        );
        const deltaKeys =
          engineRef.current.totalKeystrokes - lastSampleKeystrokesRef.current;
        const rawWpm = Math.max(0, Math.round((deltaKeys / 5) * 60));
        const errorsCount =
          totalErrorsRef.current - lastSampleErrorsRef.current;

        telemetryRef.current.push({
          second,
          wpm,
          rawWpm,
          errorsCount,
        });

        lastSampleKeystrokesRef.current = engineRef.current.totalKeystrokes;
        lastSampleErrorsRef.current = totalErrorsRef.current;
        nextSampleSecondRef.current += 1;
      }

      if (includePartialTail && activeConfig.mode !== "time") {
        const prevSecond = nextSampleSecondRef.current - 1;
        const tailMs = elapsedMs - prevSecond * 1000;
        if (telemetryRef.current.length === 0 || tailMs >= 250) {
          const safeTotalMs = Math.max(elapsedMs, 100);
          const safeTailMs = Math.max(tailMs, 100);
          const second = Number((safeTotalMs / 1000).toFixed(1));
          const correctChars = countCorrectCharsForWpm(
            engineRef.current,
            activeConfig.mode
          );
          const wpm = Math.max(
            0,
            Math.round(correctChars / 5 / (safeTotalMs / 60_000))
          );
          const deltaKeys =
            engineRef.current.totalKeystrokes - lastSampleKeystrokesRef.current;
          const rawWpm = Math.max(
            0,
            Math.round(deltaKeys / 5 / (safeTailMs / 60_000))
          );
          const errorsCount =
            totalErrorsRef.current - lastSampleErrorsRef.current;

          telemetryRef.current.push({
            second,
            wpm,
            rawWpm,
            errorsCount,
          });
        }
      }
    },
    []
  );

  const buildStartParams = useCallback(
    (targetConfig: TestConfig, wordStreamHash: string): TestSessionStartParams => ({
      mode: targetConfig.mode,
      modeValue: getModeValueForConfig(targetConfig),
      language: getLanguageLabelForConfig(targetConfig),
      wordStreamHash,
    }),
    []
  );

  const toSavePayload = useCallback(
    (
      res: TestResult,
      testToken: string,
      timingSummary: KeystrokeTimingSummary
    ): SaveResultPayload => {
      return {
        testToken,
        wordStreamHash: activeWordStreamHashRef.current,
        mode: res.config.mode,
        modeValue: getModeValueForConfig(res.config),
        language: getLanguageLabelForConfig(res.config),
        wpm: res.netWpm,
        rawWpm: res.rawWpm,
        accuracy: res.accuracy,
        consistency: res.consistency,
        completedWords: res.completedWords,
        correctSpaces: res.correctSpaces,
        correctKeystrokes: res.correctKeystrokes,
        telemetry: res.telemetry,
        charStats: res.characters,
        timingSummary,
      };
    },
    []
  );

  const persistCompletedResult = useCallback(
    async (
      completedResult: TestResult,
      timingSummary: KeystrokeTimingSummary,
      runSeq: number
    ) => {
      if (isSubmittingSaveRef.current) return;
      isSubmittingSaveRef.current = true;
      setSaveStatus({ status: "saving" });

      const startParams = buildStartParams(
        completedResult.config,
        activeWordStreamHashRef.current
      );

      try {
        const existingToken =
          serverSessionTokenRef.current ??
          (serverSessionPromiseRef.current
            ? await serverSessionPromiseRef.current
            : null);
        if (sessionSeqRef.current !== runSeq) return;

        const tokenState = { token: existingToken };
        const outcome = await submitResultWithTokenRecovery({
          tokenState,
          startParams,
          recoveryElapsedMs: completedResult.elapsedMs,
          buildPayload: (token) =>
            toSavePayload(completedResult, token, timingSummary),
        });

        if (sessionSeqRef.current !== runSeq) return;

        if (!outcome.ok) {
          if (tokenState.token) {
            serverSessionTokenRef.current = tokenState.token;
          }
          setSaveStatus({
            status: "error",
            errorMessage: outcome.errorMessage ?? "Failed to save score.",
          });
          return;
        }

        serverSessionTokenRef.current = outcome.testToken;
        setSaveStatus({
          status: "saved",
          isNewPersonalBest: Boolean(outcome.data.isNewPersonalBest),
          previousBestWpm:
            typeof outcome.data.previousBestWpm === "number"
              ? outcome.data.previousBestWpm
              : null,
        });

        if (
          isMilestoneUnlockEligibleSavedRun({
            mode: completedResult.config.mode,
            modeValue: getModeValueForConfig(completedResult.config),
            wpm: completedResult.netWpm,
            accuracy: completedResult.accuracy,
            elapsedMs: timingSummary.elapsedMs,
            keystrokeCount: timingSummary.keystrokeCount,
          })
        ) {
          syncAccountBestWpm(completedResult.netWpm);
        }
      } finally {
        if (sessionSeqRef.current === runSeq) {
          isSubmittingSaveRef.current = false;
        }
      }
    },
    [buildStartParams, syncAccountBestWpm, toSavePayload]
  );

  const requestServerTestToken = useCallback(
    async (
      targetConfig: TestConfig,
      wordStreamHash: string,
      sessionSeq: number
    ): Promise<string | null> => {
      try {
        const res = await fetch("/api/tests/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildStartParams(targetConfig, wordStreamHash)),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { testToken?: string };
        const token =
          typeof data.testToken === "string" ? data.testToken : null;
        if (sessionSeqRef.current === sessionSeq) {
          serverSessionTokenRef.current = token;
        }
        return token;
      } catch {
        return null;
      }
    },
    [buildStartParams]
  );

  const finishTest = useCallback(
    (explicitElapsedMs?: number) => {
      if (statusRef.current === "finished") return;

      stopTimerLoop();
      statusRef.current = "finished";
      setFocusMode(false);

      const now = performance.now();
      const elapsedMs =
        explicitElapsedMs ??
        (startPerfRef.current !== null ? now - startPerfRef.current : 0);

      flushTelemetryThrough(elapsedMs, true);

      const finalResult = calculateTestResult(
        engineRef.current,
        elapsedMs,
        configRef.current,
        {
          telemetry: telemetryRef.current,
          quoteAuthor:
            configRef.current.mode === "quote"
              ? activeQuoteRef.current?.author
              : undefined,
          quoteId:
            configRef.current.mode === "quote"
              ? activeQuoteRef.current?.id
              : undefined,
        }
      );

      const timingSummary = summarizeKeystrokeTimings(
        flightDeltasRef.current,
        dwellDeltasRef.current,
        finalResult.elapsedMs,
        engineRef.current.totalKeystrokes
      );
      lastTimingSummaryRef.current = timingSummary;

      setStatus("finished");
      setResult(finalResult);
      soundEngine.play("complete");
      if (isMilestoneUnlockEligibleResult(finalResult)) {
        recordCompletedTestWpm(finalResult.netWpm);
      }

      if (sessionUser) {
        const finishedSeq = sessionSeqRef.current;
        void persistCompletedResult(finalResult, timingSummary, finishedSeq);
      } else {
        setSaveStatus({ status: "idle" });
      }
    },
    [
      flushTelemetryThrough,
      persistCompletedResult,
      recordCompletedTestWpm,
      sessionUser,
      setFocusMode,
      stopTimerLoop,
    ]
  );

  const startTimerLoop = useCallback(() => {
    stopTimerLoop();
    const startTime = performance.now();
    startPerfRef.current = startTime;
    lastDisplayedCounterRef.current = "";
    lastDisplayedElapsedRef.current = "";

    const tick = () => {
      if (statusRef.current !== "running" || startPerfRef.current === null) {
        return;
      }

      const elapsedMs = performance.now() - startPerfRef.current;
      const activeConfig = configRef.current;

      flushTelemetryThrough(elapsedMs, false);

      if (activeConfig.mode === "time") {
        const totalMs = activeConfig.timeSeconds * 1000;
        const remainingMs = Math.max(0, totalMs - elapsedMs);
        const remainingSeconds = String(Math.ceil(remainingMs / 1000));

        if (
          livePrimaryRef.current &&
          lastDisplayedCounterRef.current !== remainingSeconds
        ) {
          livePrimaryRef.current.textContent = remainingSeconds;
          lastDisplayedCounterRef.current = remainingSeconds;
        }

        if (remainingMs <= 0) {
          finishTest(totalMs);
          return;
        }
      } else {
        const elapsedText = `${(elapsedMs / 1000).toFixed(1)}s`;
        if (
          liveSecondaryRef.current &&
          lastDisplayedElapsedRef.current !== elapsedText
        ) {
          liveSecondaryRef.current.textContent = elapsedText;
          lastDisplayedElapsedRef.current = elapsedText;
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [finishTest, flushTelemetryThrough, stopTimerLoop]);

  const resetTest = useCallback(
    (
      nextConfig?: TestConfig,
      customTextOverride?: string,
      explicitQuote?: QuoteEntry | null
    ) => {
      stopTimerLoop();
      if (caretIdleTimerRef.current !== null) {
        window.clearTimeout(caretIdleTimerRef.current);
        caretIdleTimerRef.current = null;
      }
      if (blurGraceTimerRef.current !== null) {
        window.clearTimeout(blurGraceTimerRef.current);
        blurGraceTimerRef.current = null;
      }

      if (customTextOverride !== undefined) {
        customTextRef.current = customTextOverride;
        setCustomTextDraft(customTextOverride);
      }

      const targetConfig = nextConfig ?? configRef.current;
      configRef.current = targetConfig;
      if (nextConfig) {
        setConfig(nextConfig);
      }

      const { words: freshWords, quote } = buildSessionWords(
        targetConfig,
        customTextRef.current,
        activeQuoteRef.current?.id,
        explicitQuote
      );
      activeQuoteRef.current = quote;

      engineRef.current = createEngineState(freshWords);
      wordRefs.current = [];
      scrollOffsetRef.current = 0;
      startPerfRef.current = null;
      lastDisplayedCounterRef.current = "";
      lastDisplayedElapsedRef.current = "";
      telemetryRef.current = [];
      nextSampleSecondRef.current = 1;
      lastSampleKeystrokesRef.current = 0;
      lastSampleErrorsRef.current = 0;
      totalErrorsRef.current = 0;
      lastKeydownPerfRef.current = null;
      activeKeydownMapRef.current.clear();
      flightDeltasRef.current = [];
      dwellDeltasRef.current = [];
      isComposingRef.current = false;
      handledDeleteInBeforeInputRef.current = false;
      sessionSeqRef.current += 1;
      activeWordStreamHashRef.current = computeWordStreamHash(freshWords);
      serverSessionPromiseRef.current = null;
      serverSessionTokenRef.current = null;
      lastTimingSummaryRef.current = null;
      isSubmittingSaveRef.current = false;
      statusRef.current = "idle";
      setFocusMode(false);

      syncHiddenInputSentinel(inputRef.current);

      setStatus("idle");
      setResult(null);
      setSaveStatus({ status: "idle" });
      setIsFocused(true);
      setTestSession((prev) => ({
        id: prev.id + 1,
        words: freshWords,
        quoteAuthor: quote?.author ?? null,
        quoteId: quote?.id ?? null,
      }));
    },
    [setFocusMode, stopTimerLoop]
  );

  const maybeAppendTimedWords = useCallback(() => {
    if (configRef.current.mode !== "time") return;
    const engine = engineRef.current;
    const remaining = engine.words.length - engine.currentWordIndex;
    if (remaining >= TIMED_APPEND_THRESHOLD) return;

    const lastWord = engine.words[engine.words.length - 1];
    const extraWords = generateWords(TIMED_APPEND_BATCH, {
      previousWord: lastWord,
      language: configRef.current.language ?? "english_200",
      punctuation: configRef.current.punctuation,
      numbers: configRef.current.numbers,
    });

    engine.words.push(...extraWords);
    engine.typedWords.push(
      ...Array.from({ length: extraWords.length }, () => "")
    );

    setTestSession((prev) => ({
      ...prev,
      words: [...prev.words, ...extraWords],
    }));
  }, []);

  const recordMutatedStepTiming = useCallback(
    (code: string, isRepeat: boolean) => {
      if (isRepeat) return;
      const now = performance.now();
      if (
        lastKeydownPerfRef.current !== null &&
        flightDeltasRef.current.length < 10_000
      ) {
        flightDeltasRef.current.push(
          Math.max(0, Math.min(10_000, now - lastKeydownPerfRef.current))
        );
      }
      lastKeydownPerfRef.current = now;
      if (code && !activeKeydownMapRef.current.has(code)) {
        activeKeydownMapRef.current.set(code, now);
      }
    },
    []
  );

  const handleEngineAction = useCallback(
    (action: KeyInputAction, timingMeta?: TimingCaptureMeta): boolean => {
      if (
        statusRef.current === "finished" ||
        isCustomModalOpenRef.current ||
        isQuoteBrowserOpenRef.current
      ) {
        return false;
      }

      const engine = engineRef.current;
      const outcome = applyInputAction(
        engine,
        action,
        configRef.current.mode
      );

      const didMutate = outcome.affectedWordIndices.length > 0;

      if (
        didMutate &&
        timingMeta?.recordTiming &&
        (action.type === "char" || action.type === "space")
      ) {
        recordMutatedStepTiming(timingMeta.code, timingMeta.isRepeat);
      }

      if (action.type === "char" && outcome.hadError && didMutate) {
        totalErrorsRef.current += 1;
      }

      // Play tactile Web Audio feedback for keystrokes, spacebar thocks, and mistake ticks
      if (action.type === "space" && didMutate) {
        soundEngine.play("space");
      } else if (action.type === "char") {
        soundEngine.play(outcome.hadError ? "error" : "click");
      } else if (action.type === "backspace" && didMutate) {
        soundEngine.play("click");
      }

      if (outcome.startedTest && statusRef.current === "idle") {
        statusRef.current = "running";
        setStatus("running");
        startTimerLoop();

        const startHash = computeWordStreamHash(engine.words);
        activeWordStreamHashRef.current = startHash;
        serverSessionPromiseRef.current = requestServerTestToken(
          configRef.current,
          startHash,
          sessionSeqRef.current
        );
      }

      if (
        (outcome.startedTest || statusRef.current === "running") &&
        !outcome.completedTest
      ) {
        setFocusMode(true);
      }

      for (const wordIdx of outcome.affectedWordIndices) {
        syncWordDom(wordIdx);
      }

      if (
        isFiniteWordMode(configRef.current.mode) &&
        livePrimaryRef.current &&
        (action.type === "space" ||
          action.type === "backspace" ||
          outcome.completedTest)
      ) {
        const totalWords = engine.words.length;
        const completed = outcome.completedTest
          ? totalWords
          : Math.min(engine.currentWordIndex, totalWords);
        const label = `${completed}/${totalWords}`;
        if (lastDisplayedCounterRef.current !== label) {
          livePrimaryRef.current.textContent = label;
          lastDisplayedCounterRef.current = label;
        }
      }

      if (outcome.completedTest) {
        finishTest();
        return didMutate;
      }

      if (action.type === "space") {
        maybeAppendTimedWords();
      }

      markCaretBurst();
      updateCaretAndScroll();
      return didMutate;
    },
    [
      finishTest,
      markCaretBurst,
      maybeAppendTimedWords,
      recordMutatedStepTiming,
      requestServerTestToken,
      setFocusMode,
      startTimerLoop,
      syncWordDom,
      updateCaretAndScroll,
    ]
  );

  const executeGuestResultSubmit = useCallback(async (): Promise<GuestPendingOutcome | null> => {
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(PENDING_GUEST_RESULT_KEY);
    } catch {
      return null;
    }
    if (!raw) return null;

    let payload: SaveResultPayload;
    try {
      payload = JSON.parse(raw) as SaveResultPayload;
    } catch {
      try {
        window.sessionStorage.removeItem(PENDING_GUEST_RESULT_KEY);
      } catch {
        // Ignore storage error
      }
      return null;
    }

    const dedupeKey = payload.testToken || payload.wordStreamHash || raw;
    let promise = inFlightGuestSaves.get(dedupeKey);
    if (!promise) {
      promise = (async (): Promise<GuestPendingOutcome> => {
        try {
          const tokenState = { token: payload.testToken || null };
          const outcome = await submitResultWithTokenRecovery({
            tokenState,
            startParams: {
              mode: payload.mode,
              modeValue: payload.modeValue,
              language: payload.language,
              wordStreamHash: payload.wordStreamHash,
            },
            recoveryElapsedMs: payload.timingSummary.elapsedMs,
            buildPayload: (token) => ({
              ...payload,
              testToken: token,
            }),
          });

          if (outcome.ok) {
            try {
              window.sessionStorage.removeItem(PENDING_GUEST_RESULT_KEY);
            } catch {
              // Ignore storage cleanup error
            }
            if (
              isMilestoneUnlockEligibleSavedRun({
                mode: payload.mode,
                modeValue: payload.modeValue,
                wpm: payload.wpm,
                accuracy: payload.accuracy,
                elapsedMs: payload.timingSummary.elapsedMs,
                keystrokeCount: payload.timingSummary.keystrokeCount,
              })
            ) {
              syncAccountBestWpm(payload.wpm);
            }
            return {
              ok: true,
              retryable: false,
              message: `Saved ${payload.wpm} WPM${
                outcome.data.isNewPersonalBest ? " · New Personal Best!" : ""
              } to your profile.`,
            };
          }

          if (tokenState.token && tokenState.token !== payload.testToken) {
            try {
              window.sessionStorage.setItem(
                PENDING_GUEST_RESULT_KEY,
                JSON.stringify({ ...payload, testToken: tokenState.token })
              );
            } catch {
              // Ignore storage error
            }
          }

          return {
            ok: false,
            retryable: outcome.retryable,
            message: outcome.errorMessage || "Failed to save your guest score.",
          };
        } catch {
          return {
            ok: false,
            retryable: true,
            message: "Network error while saving your guest score.",
          };
        } finally {
          inFlightGuestSaves.delete(dedupeKey);
        }
      })();
      inFlightGuestSaves.set(dedupeKey, promise);
    }

    return promise;
  }, [syncAccountBestWpm]);

  const submitPendingGuestResult = useCallback(() => {
    void executeGuestResultSubmit().then((outcome) => {
      if (!outcome) return;
      setPendingBanner({
        kind: outcome.ok ? "success" : "error",
        message: outcome.message,
        retryable: outcome.retryable,
      });
    });
  }, [executeGuestResultSubmit]);

  // Persist a guest's stashed test score right after returning from OAuth sign-in
  useEffect(() => {
    if (!sessionUser) return;
    let cancelled = false;
    void executeGuestResultSubmit().then((outcome) => {
      if (!cancelled && outcome) {
        setPendingBanner({
          kind: outcome.ok ? "success" : "error",
          message: outcome.message,
          retryable: outcome.retryable,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sessionUser, executeGuestResultSubmit]);

  // Ensure initial hidden input focus on mount and after resets
  useEffect(() => {
    if (status === "finished" || isCustomModalOpen || isQuoteBrowserOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus({ preventScroll: true });
        if (!isComposingRef.current) {
          syncHiddenInputSentinel(el);
        }
      }
      setIsFocused(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [testSession.id, status, isCustomModalOpen, isQuoteBrowserOpen]);

  // Position caret and lock 3-line viewport height on mount, reset, resize, & webfont load
  useLayoutEffect(() => {
    if (status === "finished") return;
    updateCaretAndScroll();
  }, [testSession.id, status, updateCaretAndScroll]);

  useEffect(() => {
    const innerEl = wordsInnerRef.current;
    if (!innerEl || status === "finished") return;

    let cancelled = false;
    const syncMetrics = () => {
      if (!cancelled) {
        updateCaretAndScroll();
      }
    };

    const observer = new ResizeObserver(syncMetrics);
    observer.observe(innerEl);

    const fontSet = typeof document !== "undefined" ? document.fonts : undefined;
    if (fontSet) {
      void fontSet.ready.then(syncMetrics);
      fontSet.addEventListener?.("loadingdone", syncMetrics);
    }

    return () => {
      cancelled = true;
      observer.disconnect();
      fontSet?.removeEventListener?.("loadingdone", syncMetrics);
    };
  }, [testSession.id, status, updateCaretAndScroll]);

  // Global keyboard shortcuts, auto-focus, and Focus Mode mouse-move restoration
  useEffect(() => {
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (!e.isTrusted) {
        e.preventDefault();
        return;
      }
      if (isCustomModalOpenRef.current || isQuoteBrowserOpenRef.current) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        e.preventDefault();
        return;
      }

      if (e.key === "Tab" || e.key === "Escape") {
        const hasOpenPopover = Boolean(
          document.querySelector(
            '[data-testid="theme-menu"], [data-testid="header-signin-menu"], [aria-expanded="true"], [role="dialog"]'
          )
        );
        if (e.key === "Tab" && hasOpenPopover) {
          return;
        }
        e.preventDefault();
        resetTest();
        return;
      }

      if (statusRef.current === "finished") return;
      if (document.activeElement === inputRef.current) return;

      if (e.isComposing || e.key === "Process") {
        focusInput();
        return;
      }

      const action = keyboardEventToAction({
        key: e.key,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        isComposing: e.isComposing,
        hasAltGraph: e.getModifierState("AltGraph"),
      });
      if (action) {
        e.preventDefault();
        focusInput();
        handleEngineAction(action, {
          code: e.code,
          isRepeat: e.repeat,
          recordTiming: true,
        });
      }
    };

    const handleWindowKeyUp = (e: KeyboardEvent) => {
      if (!e.isTrusted || !e.code) return;
      const downAt = activeKeydownMapRef.current.get(e.code);
      if (downAt === undefined) return;
      activeKeydownMapRef.current.delete(e.code);
      if (
        statusRef.current !== "finished" &&
        dwellDeltasRef.current.length < 10_000
      ) {
        dwellDeltasRef.current.push(
          Math.max(0, Math.min(5_000, performance.now() - downAt))
        );
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const prev = lastMouseRef.current;
      const moved =
        prev === null ||
        Math.abs(e.clientX - prev.x) > 1 ||
        Math.abs(e.clientY - prev.y) > 1;

      lastMouseRef.current = { x: e.clientX, y: e.clientY };

      if (moved && focusModeRef.current) {
        setFocusMode(false);
      }
    };

    const handleDocumentPointerDown = (e: PointerEvent) => {
      soundEngine.warmUp();
      if (focusModeRef.current) {
        setFocusMode(false);
      }
      if (
        statusRef.current === "finished" ||
        isCustomModalOpenRef.current ||
        isQuoteBrowserOpenRef.current
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest("button") || target?.closest("[role='dialog']")) {
        return;
      }
      focusInput();
    };

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        statusRef.current === "running" &&
        startPerfRef.current !== null &&
        configRef.current.mode === "time"
      ) {
        const elapsedMs = performance.now() - startPerfRef.current;
        const totalMs = configRef.current.timeSeconds * 1000;
        if (elapsedMs >= totalMs) {
          finishTest(totalMs);
        }
      }
    };

    window.addEventListener("keydown", handleWindowKeyDown);
    window.addEventListener("keyup", handleWindowKeyUp);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("pointerdown", handleDocumentPointerDown);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown);
      window.removeEventListener("keyup", handleWindowKeyUp);
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [finishTest, focusInput, handleEngineAction, resetTest, setFocusMode]);

  useEffect(() => {
    return () => {
      stopTimerLoop();
      if (caretIdleTimerRef.current !== null) {
        window.clearTimeout(caretIdleTimerRef.current);
      }
      if (blurGraceTimerRef.current !== null) {
        window.clearTimeout(blurGraceTimerRef.current);
      }
    };
  }, [stopTimerLoop]);

  const commitTextBatch = useCallback(
    (rawText: string) => {
      if (!rawText) return;
      // Ignore huge bursts (e.g. script-injected multi-word blocks) while allowing normal mobile swipe/IME words
      if (rawText.length > 64) return;
      let recordedEventTiming = false;
      for (const ch of rawText) {
        if (ch === "\n" || ch === "\r") continue;
        const mutated = handleEngineAction(
          ch === " " ? { type: "space" } : { type: "char", char: ch },
          {
            code: "",
            isRepeat: false,
            recordTiming: !recordedEventTiming,
          }
        );
        if (mutated) {
          recordedEventTiming = true;
        }
      }
    },
    [handleEngineAction]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!e.nativeEvent.isTrusted) {
      e.preventDefault();
      return;
    }
    if (isCustomModalOpenRef.current || isQuoteBrowserOpenRef.current) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
      e.preventDefault();
      return;
    }

    if (e.key === "Tab" || e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      resetTest();
      return;
    }

    const action = keyboardEventToAction({
      key: e.key,
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
      isComposing: e.nativeEvent.isComposing || isComposingRef.current,
      hasAltGraph: e.getModifierState("AltGraph"),
    });

    if (action) {
      e.preventDefault();
      handleEngineAction(action, {
        code: e.nativeEvent.code,
        isRepeat: e.repeat,
        recordTiming: true,
      });
    }
  };

  const handleHiddenBeforeInput = (
    e: React.FormEvent<HTMLInputElement>
  ) => {
    if (!e.nativeEvent.isTrusted) {
      e.preventDefault();
      return;
    }
    const ev = e.nativeEvent as InputEvent;
    const directive = classifyBeforeInput(
      ev.inputType ?? "",
      isComposingRef.current || ev.isComposing
    );
    if (directive === "block_paste") {
      e.preventDefault();
      return;
    }
    if (directive === "backspace_char" || directive === "backspace_word") {
      if (ev.cancelable) {
        e.preventDefault();
      }
      handledDeleteInBeforeInputRef.current = true;
      queueMicrotask(() => {
        handledDeleteInBeforeInputRef.current = false;
      });
      syncHiddenInputSentinel(e.currentTarget);
      handleEngineAction({
        type: "backspace",
        wholeWord: directive === "backspace_word",
      });
    }
  };

  const handleHiddenCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleHiddenCompositionEnd = (
    e: React.CompositionEvent<HTMLInputElement>
  ) => {
    isComposingRef.current = false;
    if (!e.nativeEvent.isTrusted) {
      syncHiddenInputSentinel(e.currentTarget);
      return;
    }

    const committed = extractCommittedInputText(
      e.currentTarget.value,
      HIDDEN_INPUT_SENTINEL,
      e.data
    );
    syncHiddenInputSentinel(e.currentTarget);
    commitTextBatch(committed);
  };

  // Fallback for mobile virtual keyboards, glide typing, Android Unidentified Backspace, & IME
  const handleHiddenInputChange = (e: React.FormEvent<HTMLInputElement>) => {
    const ev = e.nativeEvent as InputEvent;
    if (!ev.isTrusted) {
      syncHiddenInputSentinel(e.currentTarget);
      return;
    }

    const inputType = ev.inputType ?? "";
    if (handledDeleteInBeforeInputRef.current) {
      handledDeleteInBeforeInputRef.current = false;
      if (
        inputType === "deleteContentBackward" ||
        inputType === "deleteWordBackward" ||
        e.currentTarget.value === ""
      ) {
        syncHiddenInputSentinel(e.currentTarget);
        return;
      }
    }

    const directive = classifyInputChange({
      rawValue: e.currentTarget.value,
      inputType,
      isComposingState: isComposingRef.current,
      eventIsComposing: ev.isComposing,
      fallbackData: ev.data,
    });

    if (directive.kind === "defer") {
      // Wait cleanly for compositionend without wiping active OS IME buffer
      return;
    }

    if (directive.kind === "ignore") {
      syncHiddenInputSentinel(e.currentTarget);
      return;
    }

    if (directive.kind === "backspace") {
      syncHiddenInputSentinel(e.currentTarget);
      handleEngineAction({
        type: "backspace",
        wholeWord: directive.wholeWord,
      });
      return;
    }

    syncHiddenInputSentinel(e.currentTarget);
    commitTextBatch(directive.text);
  };

  const handleSelectMode = useCallback(
    (mode: TestMode) => {
      if (configRef.current.mode === mode && mode !== "quote") {
        focusInput();
        return;
      }
      resetTest({ ...configRef.current, mode });
    },
    [focusInput, resetTest]
  );

  const handleSelectTime = useCallback(
    (timeSeconds: TimedOption) => {
      resetTest({
        ...configRef.current,
        mode: "time",
        timeSeconds,
      });
    },
    [resetTest]
  );

  const handleSelectWordCount = useCallback(
    (wordCount: WordCountOption) => {
      resetTest({
        ...configRef.current,
        mode: "words",
        wordCount,
      });
    },
    [resetTest]
  );

  const handleTogglePunctuation = useCallback(() => {
    resetTest({
      ...configRef.current,
      punctuation: !configRef.current.punctuation,
    });
  }, [resetTest]);

  const handleToggleNumbers = useCallback(() => {
    resetTest({
      ...configRef.current,
      numbers: !configRef.current.numbers,
    });
  }, [resetTest]);

  const handleSelectLanguage = useCallback(
    (language: WordLanguage) => {
      if ((configRef.current.language ?? "english_200") === language) {
        focusInput();
        return;
      }
      resetTest({
        ...configRef.current,
        language,
      });
    },
    [focusInput, resetTest]
  );

  const handleSelectQuoteLength = useCallback(
    (quoteLength: QuoteLengthFilter) => {
      resetTest({
        ...configRef.current,
        mode: "quote",
        quoteLength,
      });
    },
    [resetTest]
  );

  const handleOpenQuoteBrowser = useCallback(() => {
    setFocusMode(false);
    isQuoteBrowserOpenRef.current = true;
    setIsQuoteBrowserOpen(true);
  }, [setFocusMode]);

  const handleCloseQuoteBrowser = useCallback(() => {
    isQuoteBrowserOpenRef.current = false;
    setIsQuoteBrowserOpen(false);
    window.requestAnimationFrame(() => {
      focusInput();
    });
  }, [focusInput]);

  const handleApplyQuoteSelection = useCallback(
    (quote: QuoteEntry) => {
      isQuoteBrowserOpenRef.current = false;
      setIsQuoteBrowserOpen(false);
      resetTest(
        {
          ...configRef.current,
          mode: "quote",
          quoteLength: quote.length,
        },
        undefined,
        quote
      );
    },
    [resetTest]
  );

  const handleOpenCustomModal = useCallback(() => {
    setFocusMode(false);
    isCustomModalOpenRef.current = true;
    setIsCustomModalOpen(true);
  }, [setFocusMode]);

  const handleCloseCustomModal = useCallback(() => {
    isCustomModalOpenRef.current = false;
    setIsCustomModalOpen(false);
    window.requestAnimationFrame(() => {
      focusInput();
    });
  }, [focusInput]);

  const handleApplyCustomText = useCallback(
    (text: string) => {
      isCustomModalOpenRef.current = false;
      setIsCustomModalOpen(false);
      resetTest(
        {
          ...configRef.current,
          mode: "custom",
        },
        text
      );
    },
    [resetTest]
  );

  const handleBeforeGuestOAuth = useCallback(async () => {
    if (!result) return;
    try {
      const startParams = buildStartParams(
        result.config,
        activeWordStreamHashRef.current
      );
      const existingToken =
        serverSessionTokenRef.current ??
        (serverSessionPromiseRef.current
          ? await serverSessionPromiseRef.current
          : null);
      const tokenOutcome = await acquireOrRecoverTestToken({
        tokenState: { token: existingToken },
        startParams,
        recoveryElapsedMs: result.elapsedMs,
      });
      if (!tokenOutcome.ok) return;
      const token = tokenOutcome.testToken;
      serverSessionTokenRef.current = token;
      const timingSummary =
        lastTimingSummaryRef.current ??
        summarizeKeystrokeTimings(
          flightDeltasRef.current,
          dwellDeltasRef.current,
          result.elapsedMs,
          engineRef.current.totalKeystrokes
        );
      window.sessionStorage.setItem(
        PENDING_GUEST_RESULT_KEY,
        JSON.stringify(toSavePayload(result, token, timingSummary))
      );
    } catch {
      // Ignore storage failures
    }
  }, [buildStartParams, result, toSavePayload]);

  const handleRetrySave = useCallback(() => {
    if (!result || !sessionUser || isSubmittingSaveRef.current) return;
    const timingSummary =
      lastTimingSummaryRef.current ??
      summarizeKeystrokeTimings(
        flightDeltasRef.current,
        dwellDeltasRef.current,
        result.elapsedMs,
        engineRef.current.totalKeystrokes
      );
    void persistCompletedResult(result, timingSummary, sessionSeqRef.current);
  }, [persistCompletedResult, result, sessionUser]);

  return (
    <div
      ref={rootRef}
      data-focus-mode="false"
      className={`flex min-h-screen w-full flex-col justify-between px-4 sm:px-10 ${
        status === "finished" ? "py-3 sm:py-4" : "py-6 sm:py-8"
      }`}
    >
      {/* Minimal header */}
      <header className="focus-chrome mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex items-center gap-2.5 select-none">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-6 w-6 text-accent transition-colors duration-200"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
            <path
              d="M6.5 10h1.5M10.5 10h1.5M14.5 10h3M7 14h10"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-mono text-xl font-bold tracking-tight text-text-active transition-colors duration-200">
            typcore
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs text-text-untyped sm:gap-3">
          <span data-testid="mode-badge" className="hidden md:inline text-secondary/90">
            {getHeaderBadgeText(config)}
          </span>
          <ThemeSwitcher onThemeApplied={focusInput} placement="header" />
          <SoundSwitcher onSoundChanged={focusInput} />

          <Link
            href="/learn"
            tabIndex={-1}
            data-testid="nav-learn-link"
            className="rounded-lg px-2.5 py-1.5 text-text-untyped transition-colors hover:bg-bg-card hover:text-accent"
          >
            learn
          </Link>

          <Link
            href="/leaderboards"
            tabIndex={-1}
            className="rounded-lg px-2.5 py-1.5 text-text-untyped transition-colors hover:bg-bg-card hover:text-accent"
          >
            leaderboards
          </Link>

          <HeaderUserMenu
            sessionUser={sessionUser}
            providers={oauthProviders}
            onFocusRestore={focusInput}
          />
        </div>
      </header>

      {/* Main centered workspace */}
      <main
        className={`mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center ${
          status === "finished" ? "py-1 sm:py-2" : "py-6"
        }`}
      >
        {pendingBanner && (
          <div
            data-testid="pending-score-saved-banner"
            className={`focus-chrome mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-theme-border bg-bg-card px-4 py-2 font-mono text-xs ${
              pendingBanner.kind === "error"
                ? "text-error"
                : "text-accent"
            }`}
          >
            <span>{pendingBanner.message}</span>
            {pendingBanner.retryable && (
              <button
                type="button"
                onClick={() => void submitPendingGuestResult()}
                className="rounded-md bg-bg-card-alt px-2 py-0.5 text-text-active hover:text-accent cursor-pointer"
              >
                retry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPendingBanner(null);
                try {
                  window.sessionStorage.removeItem(PENDING_GUEST_RESULT_KEY);
                } catch {
                  // Ignore storage cleanup error
                }
              }}
              className="text-text-untyped hover:text-text-active cursor-pointer"
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}

        <div
          className={`focus-chrome flex w-full justify-center ${
            status === "finished" ? "mb-2 sm:mb-3" : "mb-8 sm:mb-10"
          }`}
        >
          <ModeBar
            config={config}
            onSelectMode={handleSelectMode}
            onSelectTime={handleSelectTime}
            onSelectWordCount={handleSelectWordCount}
            onSelectLanguage={handleSelectLanguage}
            onTogglePunctuation={handleTogglePunctuation}
            onToggleNumbers={handleToggleNumbers}
            onSelectQuoteLength={handleSelectQuoteLength}
            onOpenQuoteBrowser={handleOpenQuoteBrowser}
            onOpenCustomModal={handleOpenCustomModal}
            onFocusRestore={focusInput}
          />
        </div>

        {status === "finished" && result ? (
          <>
            <ResultsView
              result={result}
              onNextTest={() => resetTest()}
              sessionUser={sessionUser}
              oauthProviders={oauthProviders}
              saveStatus={saveStatus}
              onBeforeGuestOAuth={handleBeforeGuestOAuth}
              onRetrySave={handleRetrySave}
            />
            <AdSlot
              placement="results-bottom"
              isTypingActive={false}
              className="mt-2"
            />
          </>
        ) : (
          <>
            <section
              aria-label="Typing test area"
              onClick={focusInput}
              className="relative w-full max-w-4xl cursor-text"
            >
            {/* Visually hidden input that stays focused for seamless typing */}
            <input
              ref={inputRef}
              type="text"
              aria-label="Typing test input"
              data-testid="hidden-typing-input"
              defaultValue={HIDDEN_INPUT_SENTINEL}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onPaste={(e) => e.preventDefault()}
              onDrop={(e) => e.preventDefault()}
              onBeforeInput={handleHiddenBeforeInput}
              onCompositionStart={handleHiddenCompositionStart}
              onCompositionEnd={handleHiddenCompositionEnd}
              onKeyDown={handleInputKeyDown}
              onInput={handleHiddenInputChange}
              onFocus={(e) => {
                soundEngine.warmUp();
                if (blurGraceTimerRef.current !== null) {
                  window.clearTimeout(blurGraceTimerRef.current);
                  blurGraceTimerRef.current = null;
                }
                if (!isComposingRef.current) {
                  syncHiddenInputSentinel(e.currentTarget);
                }
                setIsFocused(true);
              }}
              onBlur={() => {
                if (
                  statusRef.current === "finished" ||
                  isCustomModalOpenRef.current ||
                  isQuoteBrowserOpenRef.current
                ) {
                  return;
                }
                blurGraceTimerRef.current = window.setTimeout(() => {
                  if (
                    document.activeElement !== inputRef.current &&
                    statusRef.current !== "finished" &&
                    !isCustomModalOpenRef.current &&
                    !isQuoteBrowserOpenRef.current
                  ) {
                    setFocusMode(false);
                    setIsFocused(false);
                  }
                }, 120);
              }}
              className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
            />

            <div
              className={`mb-3 transition-opacity duration-150 text-accent ${
                status === "running" ? "opacity-100" : "opacity-75"
              }`}
            >
              <LiveCounter
                sessionId={testSession.id}
                initialPrimaryText={getInitialCounterLabel(
                  config,
                  testSession.words.length
                )}
                showElapsedSecondary={config.mode !== "time"}
                primaryRef={livePrimaryRef}
                secondaryRef={liveSecondaryRef}
              />
            </div>

            {/* 3-line smooth scrolling word viewport */}
            <div
              ref={viewportRef}
              data-testid="words-viewport"
              className="relative h-[138px] w-full overflow-hidden select-none sm:h-[147px]"
            >
              <div
                key={testSession.id}
                ref={wordsInnerRef}
                data-testid="words-container"
                className={`relative flex flex-wrap gap-x-[0.65em] gap-y-3 font-mono text-[1.6rem] transition-[transform,filter,opacity] duration-150 ease-out sm:text-[1.8rem] ${
                  isFocused ? "opacity-100 blur-0" : "opacity-45 blur-[2px]"
                }`}
              >
                {/* Smooth gliding custom caret */}
                <TypingCaret sessionId={testSession.id} caretRef={caretRef} />

                {testSession.words.map((word, wordIdx) => (
                  <WordItem
                    key={wordIdx}
                    word={word}
                    index={wordIdx}
                    registerRef={registerWordRef}
                  />
                ))}
              </div>

              {/* Subtle focus hint only if browser/tab lost focus */}
              {!isFocused && !isCustomModalOpen && !isQuoteBrowserOpen && (
                <div className="absolute inset-0 z-20 flex items-center justify-center">
                  <span className="inline-flex items-center gap-2 rounded-lg border border-theme-border bg-bg-card px-4 py-2 font-mono text-sm text-text-active">
                    Click anywhere or start typing to focus
                  </span>
                </div>
              )}
            </div>

            {/* Subtle quote attribution hint while idle in Quote mode */}
            {config.mode === "quote" && testSession.quoteAuthor && (
              <p
                data-testid="active-quote-author"
                className="focus-chrome mt-4 text-right font-mono text-xs text-secondary"
              >
                — {testSession.quoteAuthor}
              </p>
            )}

            {/* Subtle restart action */}
            <div className="focus-chrome mt-8 flex justify-center">
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => resetTest()}
                aria-label="Restart test"
                title="Restart test (Tab or Esc)"
                className="group inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-xs text-text-untyped transition-colors hover:bg-bg-card hover:text-text-active cursor-pointer"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-rotate-45"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <path
                    d="M13.2 7.2A5.3 5.3 0 1 0 12 11.4M13.5 3.5v3.7H9.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>restart</span>
              </button>
            </div>
            </section>
            <AdSlot
              placement="home-bottom"
              isTypingActive={status === "running"}
              onFocusRestore={focusInput}
              className="mt-6"
            />
          </>
        )}
      </main>

      {/* Minimal keyboard shortcuts footer */}
      <footer className="focus-chrome mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 font-mono text-xs text-text-untyped">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span>
            <kbd className="rounded border border-theme-border bg-bg-card px-1.5 py-0.5 text-text-active/85">
              tab
            </kbd>{" "}
            /{" "}
            <kbd className="rounded border border-theme-border bg-bg-card px-1.5 py-0.5 text-text-active/85">
              esc
            </kbd>{" "}
            - restart test
          </span>
          <span>
            <kbd className="rounded border border-theme-border bg-bg-card px-1.5 py-0.5 text-text-active/85">
              ctrl
            </kbd>{" "}
            +{" "}
            <kbd className="rounded border border-theme-border bg-bg-card px-1.5 py-0.5 text-text-active/85">
              backspace
            </kbd>{" "}
            - delete word
          </span>
        </div>

        <span className="hidden sm:inline text-text-untyped/80">
          {getHeaderBadgeText(config)}
        </span>
      </footer>

      {isCustomModalOpen && (
        <CustomTextModal
          isOpen={isCustomModalOpen}
          initialText={customTextDraft}
          onClose={handleCloseCustomModal}
          onApply={handleApplyCustomText}
        />
      )}

      {isQuoteBrowserOpen && (
        <QuoteBrowserModal
          isOpen={isQuoteBrowserOpen}
          activeQuoteId={testSession.quoteId}
          initialLengthFilter={config.quoteLength}
          onSelectQuote={handleApplyQuoteSelection}
          onClose={handleCloseQuoteBrowser}
        />
      )}
    </div>
  );
}
