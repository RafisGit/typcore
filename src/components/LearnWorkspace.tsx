"use client";

import Link from "next/link";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { AuthUserSummary, ConfiguredOAuthProviders } from "@/auth";
import {
  HIDDEN_INPUT_SENTINEL,
  classifyBeforeInput,
  classifyInputChange,
  extractCommittedInputText,
  keyboardEventToAction,
} from "@/lib/input-bridge";
import { soundEngine } from "@/lib/sound";
import {
  LESSON_MIN_ACCURACY,
  TUTORIAL_LESSONS,
  generateLessonContent,
  getTutorialLesson,
  type TutorialLessonDefinition,
} from "@/lib/tutorial-curriculum";
import {
  createEmptyTutorialProgress,
  isLessonUnlocked,
  loadLocalTutorialProgress,
  mergeTutorialProgress,
  recordLessonAttempt,
  saveLocalTutorialProgress,
  type TutorialProgressState,
} from "@/lib/tutorial-progress";
import {
  applyInputAction,
  calculateTestResult,
  countCorrectCharsForWpm,
  createEngineState,
  getWordCharacterTokens,
  type KeyInputAction,
  type TelemetrySnapshot,
  type TestConfig,
  type TestResult,
  type TypingEngineState,
} from "@/lib/typing-engine";
import { computeViewportScrollState } from "@/lib/viewport-scroll";
import { HeaderUserMenu } from "./AuthButtons";
import {
  FingerKeyboardGuide,
  type PressedKeyFlash,
} from "./FingerKeyboardGuide";
import { useTheme } from "./ThemeProvider";
import { ThemeSwitcher } from "./ThemeSwitcher";

type LessonRunStatus = "idle" | "running" | "finished";

interface LearnWorkspaceProps {
  initialLessonId: number;
  initialWords: string[];
  sessionUser?: AuthUserSummary | null;
  oauthProviders?: ConfiguredOAuthProviders;
  initialServerProgress?: TutorialProgressState | null;
}

function syncHiddenInputSentinel(el: HTMLInputElement | null): void {
  if (!el) return;
  el.value = HIDDEN_INPUT_SENTINEL;
  try {
    el.setSelectionRange(
      HIDDEN_INPUT_SENTINEL.length,
      HIDDEN_INPUT_SENTINEL.length
    );
  } catch {
    // Ignore selection errors when element is blurred/detached
  }
}

function computeExpectedKey(engine: TypingEngineState): string | null {
  const idx = engine.currentWordIndex;
  if (idx >= engine.words.length) return null;
  const target = engine.words[idx];
  const typed = engine.typedWords[idx] ?? "";
  if (typed.length >= target.length) {
    if (typed !== target) {
      return "Backspace";
    }
    return idx < engine.words.length - 1 ? " " : null;
  }
  return target[typed.length] ?? null;
}

function getLessonTestConfig(): TestConfig {
  return {
    mode: "custom",
    timeSeconds: 30,
    wordCount: 25,
    punctuation: false,
    numbers: false,
    quoteLength: "all",
  };
}

interface LessonWordItemProps {
  word: string;
  index: number;
  registerRef: (index: number, el: HTMLDivElement | null) => void;
}

const LessonWordItem = memo(function LessonWordItem({
  word,
  index,
  registerRef,
}: LessonWordItemProps) {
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

export function LearnWorkspace({
  initialLessonId,
  initialWords,
  sessionUser = null,
  oauthProviders = { github: false, google: false },
  initialServerProgress = null,
}: LearnWorkspaceProps) {
  const isMuted = useSyncExternalStore(
    soundEngine.subscribeMuted,
    soundEngine.getMutedSnapshot,
    soundEngine.getServerMutedSnapshot
  );

  const { syncAccountBestWpm } = useTheme();
  useEffect(() => {
    syncAccountBestWpm(sessionUser?.bestWpm);
  }, [sessionUser?.bestWpm, syncAccountBestWpm]);

  const [progress, setProgress] = useState<TutorialProgressState>(() => {
    const base = initialServerProgress ?? createEmptyTutorialProgress();
    return {
      ...base,
      currentLessonId: initialLessonId,
    };
  });
  const [activeLessonId, setActiveLessonId] = useState<number>(initialLessonId);
  const [includeSemicolonL4, setIncludeSemicolonL4] = useState<boolean>(false);
  const [includePunctuationL10, setIncludePunctuationL10] =
    useState<boolean>(true);
  const [runState, setRunState] = useState<{
    sessionId: number;
    lessonId: number;
    words: string[];
  }>(() => ({
    sessionId: 1,
    lessonId: initialLessonId,
    words: initialWords,
  }));

  const [status, setStatus] = useState<LessonRunStatus>("idle");
  const [isFocused, setIsFocused] = useState<boolean>(true);
  const [nextChar, setNextChar] = useState<string | null>(
    () => initialWords[0]?.[0] ?? null
  );
  const [pressedFlash, setPressedFlash] = useState<PressedKeyFlash | null>(
    null
  );
  const [lessonOutcome, setLessonOutcome] = useState<{
    result: TestResult;
    passed: boolean;
    firstCompletion: boolean;
  } | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const wordsInnerRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);
  const liveProgressRef = useRef<HTMLSpanElement>(null);
  const liveWpmRef = useRef<HTMLSpanElement>(null);
  const wordRefs = useRef<(HTMLDivElement | null)[]>([]);

  const engineRef = useRef<TypingEngineState>(createEngineState(initialWords));
  const statusRef = useRef<LessonRunStatus>("idle");
  const activeLessonIdRef = useRef<number>(initialLessonId);
  const includeSemicolonL4Ref = useRef<boolean>(false);
  const includePunctuationL10Ref = useRef<boolean>(true);
  const progressRef = useRef<TutorialProgressState>(progress);
  const startPerfRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const scrollOffsetRef = useRef<number>(0);
  const caretIdleTimerRef = useRef<number | null>(null);
  const blurGraceTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const flashSeqRef = useRef<number>(0);
  const isComposingRef = useRef<boolean>(false);
  const handledDeleteInBeforeInputRef = useRef<boolean>(false);

  const telemetryRef = useRef<TelemetrySnapshot[]>([]);
  const nextSampleSecondRef = useRef<number>(1);
  const lastSampleKeystrokesRef = useRef<number>(0);
  const lastSampleErrorsRef = useRef<number>(0);
  const totalErrorsRef = useRef<number>(0);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const activeLesson: TutorialLessonDefinition =
    getTutorialLesson(activeLessonId);

  const persistProgressRemote = useCallback(
    async (nextState: TutorialProgressState) => {
      if (!sessionUser) return;
      try {
        const res = await fetch("/api/learn/progress", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ progress: nextState }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          progress?: TutorialProgressState;
        };
        if (data.progress) {
          saveLocalTutorialProgress(data.progress);
          setProgress((prev) => mergeTutorialProgress(prev, data.progress!));
        }
      } catch {
        // Keep localStorage intact on transient network failure
      }
    },
    [sessionUser]
  );

  const registerWordRef = useCallback(
    (index: number, el: HTMLDivElement | null) => {
      wordRefs.current[index] = el;
    },
    []
  );

  const focusInput = useCallback(() => {
    if (statusRef.current === "finished") return;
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

  const triggerKeyFlash = useCallback((char: string, hadError: boolean) => {
    flashSeqRef.current += 1;
    const seq = flashSeqRef.current;
    setPressedFlash({ char, hadError, seq });
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setPressedFlash((curr) => (curr && curr.seq === seq ? null : curr));
    }, 150);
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

  const flushTelemetryThrough = useCallback((elapsedMs: number) => {
    const engine = engineRef.current;
    while (elapsedMs >= nextSampleSecondRef.current * 1000) {
      const sec = nextSampleSecondRef.current;
      const elapsedForSec = sec * 1000;
      const correctChars = countCorrectCharsForWpm(engine, "custom");
      const netWpm = Math.max(
        0,
        Math.round(correctChars / 5 / (elapsedForSec / 60_000))
      );
      const rawWpm = Math.max(
        0,
        Math.round(engine.totalKeystrokes / 5 / (elapsedForSec / 60_000))
      );
      const deltaKeystrokes =
        engine.totalKeystrokes - lastSampleKeystrokesRef.current;
      const deltaErrors = totalErrorsRef.current - lastSampleErrorsRef.current;
      const instantRawWpm =
        deltaKeystrokes > 0 ? Math.round((deltaKeystrokes / 5) * 60) : rawWpm;

      telemetryRef.current.push({
        second: sec,
        wpm: netWpm,
        rawWpm: telemetryRef.current.length === 0 ? rawWpm : instantRawWpm,
        errorsCount: Math.max(0, deltaErrors),
      });

      lastSampleKeystrokesRef.current = engine.totalKeystrokes;
      lastSampleErrorsRef.current = totalErrorsRef.current;
      nextSampleSecondRef.current += 1;
    }
  }, []);

  const finishLessonRun = useCallback(() => {
    if (statusRef.current === "finished") return;
    statusRef.current = "finished";
    stopTimerLoop();

    const endPerf = performance.now();
    const rawElapsedMs =
      startPerfRef.current !== null ? endPerf - startPerfRef.current : 1000;
    const safeElapsedMs = Math.max(250, rawElapsedMs);

    flushTelemetryThrough(safeElapsedMs);
    if (telemetryRef.current.length === 0) {
      const correctChars = countCorrectCharsForWpm(engineRef.current, "custom");
      const minutes = safeElapsedMs / 60_000;
      telemetryRef.current.push({
        second: Number((safeElapsedMs / 1000).toFixed(1)),
        wpm: Math.max(0, Math.round(correctChars / 5 / minutes)),
        rawWpm: Math.max(
          0,
          Math.round(engineRef.current.totalKeystrokes / 5 / minutes)
        ),
        errorsCount: totalErrorsRef.current,
      });
    }

    const finalResult = calculateTestResult(
      engineRef.current,
      safeElapsedMs,
      getLessonTestConfig(),
      { telemetry: telemetryRef.current }
    );

    const lesson = getTutorialLesson(activeLessonIdRef.current);
    const { nextState, passed, firstCompletion } = recordLessonAttempt(
      progressRef.current,
      {
        lessonId: lesson.id,
        wpm: finalResult.netWpm,
        accuracy: finalResult.accuracy,
        minAccuracy: lesson.minAccuracy,
      }
    );

    progressRef.current = nextState;
    setProgress(nextState);
    saveLocalTutorialProgress(nextState);
    void persistProgressRemote(nextState);

    setNextChar(null);
    setStatus("finished");
    setLessonOutcome({
      result: finalResult,
      passed,
      firstCompletion,
    });
  }, [flushTelemetryThrough, persistProgressRemote, stopTimerLoop]);

  const startTimerLoop = useCallback(() => {
    stopTimerLoop();
    startPerfRef.current = performance.now();

    const tick = () => {
      if (statusRef.current !== "running" || startPerfRef.current === null) {
        return;
      }

      const elapsedMs = performance.now() - startPerfRef.current;
      flushTelemetryThrough(elapsedMs);

      if (liveWpmRef.current && elapsedMs >= 300) {
        const correctChars = countCorrectCharsForWpm(
          engineRef.current,
          "custom"
        );
        const currentWpm = Math.max(
          0,
          Math.round(correctChars / 5 / (elapsedMs / 60_000))
        );
        liveWpmRef.current.textContent = `${currentWpm} wpm`;
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [flushTelemetryThrough, stopTimerLoop]);

  const startLesson = useCallback(
    (
      targetLessonId: number,
      options?: { semicolonL4?: boolean; punctuationL10?: boolean }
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

      const lesson = getTutorialLesson(targetLessonId);
      const semi = options?.semicolonL4 ?? includeSemicolonL4Ref.current;
      const punct = options?.punctuationL10 ?? includePunctuationL10Ref.current;

      const freshWords = generateLessonContent(lesson.id, {
        includeSemicolon: semi,
        includePunctuation: punct,
      });

      activeLessonIdRef.current = lesson.id;
      setActiveLessonId(lesson.id);

      engineRef.current = createEngineState(freshWords);
      wordRefs.current = [];
      scrollOffsetRef.current = 0;
      startPerfRef.current = null;
      telemetryRef.current = [];
      nextSampleSecondRef.current = 1;
      lastSampleKeystrokesRef.current = 0;
      lastSampleErrorsRef.current = 0;
      totalErrorsRef.current = 0;
      isComposingRef.current = false;
      handledDeleteInBeforeInputRef.current = false;
      statusRef.current = "idle";

      syncHiddenInputSentinel(inputRef.current);

      setStatus("idle");
      setLessonOutcome(null);
      setSyncNotice(null);
      setIsFocused(true);
      setNextChar(freshWords[0]?.[0] ?? null);
      setRunState((prev) => ({
        sessionId: prev.sessionId + 1,
        lessonId: lesson.id,
        words: freshWords,
      }));

      if (progressRef.current.currentLessonId !== lesson.id) {
        const updated: TutorialProgressState = {
          ...progressRef.current,
          currentLessonId: lesson.id,
        };
        progressRef.current = updated;
        setProgress(updated);
        saveLocalTutorialProgress(updated);
      }
    },
    [stopTimerLoop]
  );

  const hasHydratedStorageRef = useRef<boolean>(false);

  // Hydrate persisted localStorage + server progress safely after mount
  useEffect(() => {
    if (hasHydratedStorageRef.current) return;
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled || hasHydratedStorageRef.current) return;
      hasHydratedStorageRef.current = true;

      const local = loadLocalTutorialProgress();
      const serverBase =
        initialServerProgress ?? createEmptyTutorialProgress();
      const merged = mergeTutorialProgress(local, serverBase);

      progressRef.current = merged;
      setProgress(merged);
      saveLocalTutorialProgress(merged);

      if (sessionUser) {
        void persistProgressRemote(merged);
      }

      if (
        statusRef.current === "idle" &&
        merged.currentLessonId !== activeLessonIdRef.current &&
        isLessonUnlocked(merged, merged.currentLessonId)
      ) {
        startLesson(merged.currentLessonId);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [initialServerProgress, persistProgressRemote, sessionUser, startLesson]);

  const handleSelectLesson = useCallback(
    (lessonId: number) => {
      if (!isLessonUnlocked(progressRef.current, lessonId)) {
        const prevId = Math.max(1, lessonId - 1);
        setSyncNotice(
          `Complete Lesson ${prevId} with ≥ ${LESSON_MIN_ACCURACY}% accuracy or enable Free Mode to jump to Lesson ${lessonId}.`
        );
        return;
      }
      startLesson(lessonId);
    },
    [startLesson]
  );

  const handleToggleFreeMode = useCallback(() => {
    const nextFree = !progressRef.current.freeMode;
    const nextState: TutorialProgressState = {
      ...progressRef.current,
      freeMode: nextFree,
    };
    progressRef.current = nextState;
    setProgress(nextState);
    saveLocalTutorialProgress(nextState);
    setSyncNotice(null);
    void persistProgressRemote(nextState);
    focusInput();
  }, [focusInput, persistProgressRemote]);

  const handleEngineAction = useCallback(
    (action: KeyInputAction): boolean => {
      if (statusRef.current === "finished") return false;

      const engine = engineRef.current;
      const outcome = applyInputAction(engine, action, "custom");
      const didMutate = outcome.affectedWordIndices.length > 0;

      if (action.type === "char" && outcome.hadError && didMutate) {
        totalErrorsRef.current += 1;
      }

      if (action.type === "char") {
        triggerKeyFlash(action.char, outcome.hadError);
        soundEngine.play(outcome.hadError ? "error" : "click");
      } else if (action.type === "space" && didMutate) {
        triggerKeyFlash(" ", false);
        soundEngine.play("space");
      } else if (action.type === "backspace" && didMutate) {
        triggerKeyFlash("Backspace", false);
        soundEngine.play("click");
      }

      if (outcome.startedTest && statusRef.current === "idle") {
        statusRef.current = "running";
        setStatus("running");
        startTimerLoop();
      }

      for (const wordIdx of outcome.affectedWordIndices) {
        syncWordDom(wordIdx);
      }

      if (didMutate) {
        markCaretBurst();
        updateCaretAndScroll();
        if (liveProgressRef.current) {
          const doneCount = Math.min(
            engine.currentWordIndex,
            engine.words.length
          );
          liveProgressRef.current.textContent = `${doneCount} / ${engine.words.length}`;
        }
        setNextChar(computeExpectedKey(engine));
      }

      if (outcome.completedTest) {
        finishLessonRun();
      }

      return didMutate;
    },
    [
      finishLessonRun,
      markCaretBurst,
      startTimerLoop,
      syncWordDom,
      triggerKeyFlash,
      updateCaretAndScroll,
    ]
  );

  // Align caret after session changes, resizes, and font load
  useLayoutEffect(() => {
    if (status !== "finished") {
      syncWordDom(0);
      updateCaretAndScroll();
      if (liveProgressRef.current) {
        liveProgressRef.current.textContent = `0 / ${runState.words.length}`;
      }
      if (liveWpmRef.current) {
        liveWpmRef.current.textContent = "0 wpm";
      }
      focusInput();
    }
  }, [focusInput, runState.sessionId, runState.words.length, status, syncWordDom, updateCaretAndScroll]);

  useEffect(() => {
    let cancelled = false;
    const handleResize = () => {
      if (statusRef.current !== "finished") {
        updateCaretAndScroll();
      }
    };
    window.addEventListener("resize", handleResize);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled && statusRef.current !== "finished") {
          updateCaretAndScroll();
        }
      });
    }
    return () => {
      cancelled = true;
      window.removeEventListener("resize", handleResize);
    };
  }, [updateCaretAndScroll]);

  // Global Tab / Esc restart shortcut (skip when popover/menu active)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        startLesson(activeLessonIdRef.current);
        return;
      }

      if (e.key === "Tab") {
        const active = document.activeElement;
        const insideNonTypingUi =
          active instanceof HTMLElement &&
          active !== inputRef.current &&
          (active.closest("header") !== null ||
            active.closest("[role='menu']") !== null ||
            active.closest("[aria-modal='true']") !== null);
        if (insideNonTypingUi) return;

        e.preventDefault();
        startLesson(activeLessonIdRef.current);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [startLesson]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      stopTimerLoop();
      if (caretIdleTimerRef.current !== null) {
        window.clearTimeout(caretIdleTimerRef.current);
      }
      if (blurGraceTimerRef.current !== null) {
        window.clearTimeout(blurGraceTimerRef.current);
      }
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, [stopTimerLoop]);

  const handleHiddenBeforeInput = useCallback(
    (e: React.FormEvent<HTMLInputElement>) => {
      const nativeEvent = e.nativeEvent as InputEvent;
      if (!nativeEvent.isTrusted) {
        e.preventDefault();
        return;
      }

      const directive = classifyBeforeInput(
        nativeEvent.inputType ?? "",
        isComposingRef.current
      );

      if (directive === "block_paste") {
        e.preventDefault();
        return;
      }

      if (
        directive === "backspace_word" ||
        directive === "backspace_char"
      ) {
        handledDeleteInBeforeInputRef.current = true;
        handleEngineAction({
          type: "backspace",
          wholeWord: directive === "backspace_word",
        });
      }
    },
    [handleEngineAction]
  );

  const handleHiddenCompositionStart = useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const handleHiddenCompositionEnd = useCallback(
    (e: React.CompositionEvent<HTMLInputElement>) => {
      isComposingRef.current = false;
      const el = e.currentTarget;
      const committed = extractCommittedInputText(
        el.value,
        HIDDEN_INPUT_SENTINEL,
        e.data
      );
      syncHiddenInputSentinel(el);
      if (!committed || !e.nativeEvent.isTrusted) return;

      for (const ch of committed) {
        if (ch === " ") {
          handleEngineAction({ type: "space" });
        } else if (ch !== "\n" && ch !== "\r" && ch !== "\t") {
          handleEngineAction({ type: "char", char: ch });
        }
      }
    },
    [handleEngineAction]
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (!e.nativeEvent.isTrusted) {
        e.preventDefault();
        return;
      }

      if (e.key === "Tab" || e.key === "Escape") {
        return;
      }

      soundEngine.warmUp();

      const action = keyboardEventToAction({
        key: e.key,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        isComposing: e.nativeEvent.isComposing || isComposingRef.current,
        hasAltGraph: e.getModifierState("AltGraph"),
      });

      if (!action) return;

      e.preventDefault();
      if (!isComposingRef.current) {
        syncHiddenInputSentinel(e.currentTarget);
      }
      handleEngineAction(action);
    },
    [handleEngineAction]
  );

  const handleHiddenInputChange = useCallback(
    (e: React.FormEvent<HTMLInputElement>) => {
      const nativeEvent = e.nativeEvent as InputEvent;
      const el = e.currentTarget;
      const rawValue = el.value;
      const inputType = nativeEvent.inputType ?? "";

      const directive = classifyInputChange({
        rawValue,
        inputType,
        isComposingState: isComposingRef.current,
        eventIsComposing: Boolean(nativeEvent.isComposing),
        fallbackData: nativeEvent.data,
      });

      if (directive.kind === "defer") return;

      syncHiddenInputSentinel(el);

      if (!nativeEvent.isTrusted || directive.kind === "ignore") {
        handledDeleteInBeforeInputRef.current = false;
        return;
      }

      if (directive.kind === "backspace") {
        if (handledDeleteInBeforeInputRef.current) {
          handledDeleteInBeforeInputRef.current = false;
          return;
        }
        handleEngineAction({
          type: "backspace",
          wholeWord: directive.wholeWord,
        });
        return;
      }

      handledDeleteInBeforeInputRef.current = false;
      for (const ch of directive.text) {
        if (ch === " ") {
          handleEngineAction({ type: "space" });
        } else if (ch !== "\n" && ch !== "\r" && ch !== "\t") {
          handleEngineAction({ type: "char", char: ch });
        }
      }
    },
    [handleEngineAction]
  );

  const completedCount = TUTORIAL_LESSONS.filter((l) =>
    Boolean(progress.lessons[l.id]?.completed)
  ).length;

  const canAdvanceNext =
    activeLesson.id < TUTORIAL_LESSONS.length &&
    (Boolean(lessonOutcome?.passed) ||
      progress.freeMode ||
      isLessonUnlocked(progress, activeLesson.id + 1));

  return (
    <div className="flex min-h-screen w-full flex-col justify-between px-4 py-6 sm:px-10 sm:py-8">
      {/* Header matching TypCore navigation */}
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Link
          href="/"
          className="flex items-center gap-2.5 select-none transition-opacity hover:opacity-85"
        >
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
          <span className="font-mono text-xl font-bold tracking-tight text-text-active">
            typcore
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-text-untyped sm:gap-3">
          <span className="hidden md:inline text-secondary/90">
            learn · beginner ({completedCount}/12)
          </span>
          <ThemeSwitcher onThemeApplied={focusInput} placement="header" />
          <button
            type="button"
            tabIndex={-1}
            aria-label={isMuted ? "Unmute keyboard sounds" : "Mute keyboard sounds"}
            aria-pressed={!isMuted}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              soundEngine.setMuted(!isMuted, true);
              focusInput();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer ${
              isMuted
                ? "text-text-untyped hover:bg-bg-card hover:text-text-active"
                : "text-text-active hover:bg-bg-card"
            }`}
          >
            <span>{isMuted ? "muted" : "sound"}</span>
          </button>
          <Link
            href="/"
            className="rounded-lg border border-theme-border bg-bg-card px-2.5 py-1.5 text-text-active transition-colors hover:border-accent/50 hover:text-accent"
          >
            typing test
          </Link>
          <Link
            href="/leaderboards"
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

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-5 py-6">
        {/* Curriculum Stepper + Controls */}
        <section
          aria-label="12-lesson touch-typing curriculum"
          className="w-full max-w-4xl rounded-2xl border border-theme-border bg-bg-card p-3.5 transition-colors duration-200 sm:p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-mono text-sm font-bold text-text-active sm:text-base">
                touch-typing curriculum · {completedCount} / 12 completed
              </h1>
              <p className="font-mono text-[11px] text-text-untyped">
                Progress saves automatically locally
                {sessionUser ? " and syncs to your account" : ""}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeLesson.id === 4 && (
                <button
                  type="button"
                  data-testid="toggle-lesson4-semicolon"
                  aria-pressed={includeSemicolonL4}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const nextVal = !includeSemicolonL4;
                    includeSemicolonL4Ref.current = nextVal;
                    setIncludeSemicolonL4(nextVal);
                    startLesson(4, { semicolonL4: nextVal });
                  }}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                    includeSemicolonL4
                      ? "border-accent bg-accent/15 text-accent font-medium"
                      : "border-theme-border bg-bg-main text-text-untyped hover:text-text-active"
                  }`}
                >
                  ; punctuation: {includeSemicolonL4 ? "on" : "off"}
                </button>
              )}

              {activeLesson.id === 10 && (
                <button
                  type="button"
                  data-testid="toggle-lesson10-punctuation"
                  aria-pressed={includePunctuationL10}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const nextVal = !includePunctuationL10;
                    includePunctuationL10Ref.current = nextVal;
                    setIncludePunctuationL10(nextVal);
                    startLesson(10, { punctuationL10: nextVal });
                  }}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                    includePunctuationL10
                      ? "border-accent bg-accent/15 text-accent font-medium"
                      : "border-theme-border bg-bg-main text-text-untyped hover:text-text-active"
                  }`}
                >
                  , / . phrasing: {includePunctuationL10 ? "on" : "off"}
                </button>
              )}

              <button
                type="button"
                data-testid="free-mode-toggle"
                aria-pressed={progress.freeMode}
                onPointerDown={(e) => e.preventDefault()}
                onClick={handleToggleFreeMode}
                className={`rounded-lg border px-3 py-1 font-mono text-xs transition-colors cursor-pointer ${
                  progress.freeMode
                    ? "border-accent bg-accent/15 font-semibold text-accent shadow-accent-glow"
                    : "border-theme-border bg-bg-card-alt text-text-untyped hover:border-accent/50 hover:text-text-active"
                }`}
              >
                Free Mode: {progress.freeMode ? "ON" : "OFF"}
              </button>
            </div>
          </div>

          {/* 12-Lesson Stepper Grid */}
          <div
            data-testid="lesson-stepper"
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-6"
          >
            {TUTORIAL_LESSONS.map((lesson) => {
              const rec = progress.lessons[lesson.id];
              const isCompleted = Boolean(rec?.completed);
              const unlocked = isLessonUnlocked(progress, lesson.id);
              const isActive = lesson.id === activeLesson.id;

              return (
                <button
                  key={lesson.id}
                  type="button"
                  data-testid={`lesson-step-${lesson.id}`}
                  aria-current={isActive ? "step" : undefined}
                  aria-disabled={!unlocked}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectLesson(lesson.id)}
                  className={`flex flex-col items-start gap-0.5 rounded-xl border px-2.5 py-2 text-left font-mono transition-all cursor-pointer ${
                    isActive
                      ? "border-accent bg-bg-card-alt text-accent shadow-accent-glow"
                      : isCompleted
                        ? "border-theme-border bg-bg-main/80 text-text-typed hover:border-accent/60"
                        : unlocked
                          ? "border-theme-border bg-bg-main/50 text-text-active hover:border-accent/50"
                          : "border-theme-border/60 bg-bg-main/30 text-text-untyped opacity-60 hover:opacity-85"
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[10px]">
                    <span className="font-bold">
                      {String(lesson.id).padStart(2, "0")}
                    </span>
                    {isCompleted ? (
                      <span
                        data-testid={`lesson-check-${lesson.id}`}
                        className="text-text-typed font-bold"
                        title="Completed"
                      >
                        ✓
                      </span>
                    ) : !unlocked ? (
                      <span aria-label="Locked" title="Complete previous lesson or enable Free Mode">
                        🔒
                      </span>
                    ) : null}
                  </div>
                  <span className="w-full truncate text-[11px] font-medium">
                    {lesson.shortTitle}
                  </span>
                  <span className="w-full truncate text-[9px] text-text-untyped">
                    {rec && rec.bestAccuracy > 0
                      ? `${rec.bestWpm} wpm · ${rec.bestAccuracy}%`
                      : lesson.kind === "keys"
                        ? `${lesson.targetCount} key targets`
                        : `${lesson.targetCount} words`}
                  </span>
                </button>
              );
            })}
          </div>

          {syncNotice && (
            <p
              data-testid="lesson-lock-notice"
              className="mt-2.5 font-mono text-[11px] text-secondary"
            >
              {syncNotice}
            </p>
          )}
        </section>

        {/* Active Lesson Info + Drill Area or Completion Card */}
        <section className="w-full max-w-4xl">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-accent">
                <span>
                  Lesson {activeLesson.id} of {TUTORIAL_LESSONS.length}
                </span>
                <span className="text-text-untyped">·</span>
                <span className="text-text-untyped">
                  Goal: ≥ {activeLesson.minAccuracy}% accuracy
                </span>
              </div>
              <h2
                data-testid="active-lesson-title"
                className="mt-0.5 font-mono text-lg font-bold text-text-active sm:text-xl"
              >
                {activeLesson.title}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-text-untyped">
                {activeLesson.description}
              </p>
            </div>

            <div className="flex items-center gap-3 font-mono text-sm tabular-nums">
              <span
                ref={liveProgressRef}
                data-testid="lesson-progress-counter"
                className="text-accent font-medium"
              >
                0 / {runState.words.length}
              </span>
              <span className="text-text-untyped">·</span>
              <span ref={liveWpmRef} className="text-text-untyped">
                0 wpm
              </span>
            </div>
          </div>

          {status === "finished" && lessonOutcome ? (
            <div
              data-testid="lesson-result-card"
              className="rounded-2xl border border-theme-border bg-bg-card p-6 transition-colors duration-200 sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-theme-border pb-4">
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold ${
                      lessonOutcome.passed
                        ? "border-accent/50 bg-accent/15 text-accent shadow-accent-glow"
                        : "border-error/50 bg-error/15 text-error"
                    }`}
                  >
                    {lessonOutcome.passed
                      ? lessonOutcome.firstCompletion
                        ? "✓ Lesson Passed & Unlocked Next!"
                        : "✓ Lesson Passed"
                      : `Aim for ≥ ${activeLesson.minAccuracy}% accuracy to pass`}
                  </span>
                </div>
                <span className="font-mono text-xs text-text-untyped">
                  {lessonOutcome.result.elapsedSeconds}s elapsed
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-4">
                <div>
                  <p className="font-mono text-xs text-text-untyped">wpm</p>
                  <p
                    data-testid="lesson-result-wpm"
                    className="mt-1 font-mono text-3xl font-bold text-accent tabular-nums"
                  >
                    {lessonOutcome.result.netWpm}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-xs text-text-untyped">accuracy</p>
                  <p
                    data-testid="lesson-result-accuracy"
                    className="mt-1 font-mono text-3xl font-bold text-text-active tabular-nums"
                  >
                    {lessonOutcome.result.accuracy}%
                  </p>
                </div>
                <div>
                  <p className="font-mono text-xs text-text-untyped">raw wpm</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-text-active tabular-nums">
                    {lessonOutcome.result.rawWpm}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-xs text-text-untyped">errors</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-error tabular-nums">
                    {lessonOutcome.result.characters.incorrect +
                      lessonOutcome.result.characters.extra}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {canAdvanceNext && (
                  <button
                    type="button"
                    data-testid="next-lesson-button"
                    onClick={() => startLesson(activeLesson.id + 1)}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 font-mono text-xs font-bold text-bg-main transition-opacity hover:opacity-90 cursor-pointer"
                  >
                    <span>Next Lesson ({activeLesson.id + 1}) &rarr;</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="restart-lesson-button"
                  onClick={() => startLesson(activeLesson.id)}
                  className="inline-flex items-center gap-2 rounded-xl border border-theme-border bg-bg-card-alt px-4 py-2.5 font-mono text-xs font-medium text-text-active transition-colors hover:border-accent hover:text-accent cursor-pointer"
                >
                  <span>Restart Lesson</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={focusInput}
              className="relative rounded-2xl border border-theme-border bg-bg-card/55 px-4 py-5 cursor-text sm:px-6"
            >
              <input
                ref={inputRef}
                type="text"
                aria-label="Lesson typing input"
                data-testid="learn-hidden-input"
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
                  if (statusRef.current === "finished") return;
                  blurGraceTimerRef.current = window.setTimeout(() => {
                    if (
                      document.activeElement !== inputRef.current &&
                      statusRef.current !== "finished"
                    ) {
                      setIsFocused(false);
                    }
                  }, 120);
                }}
                className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
              />

              <div
                ref={viewportRef}
                data-testid="learn-words-viewport"
                className="relative h-[138px] w-full overflow-hidden select-none sm:h-[147px]"
              >
                <div
                  key={runState.sessionId}
                  ref={wordsInnerRef}
                  data-testid="learn-words-container"
                  className={`relative flex flex-wrap gap-x-[0.75em] gap-y-3 font-mono text-[1.55rem] transition-[transform,filter,opacity] duration-150 ease-out sm:text-[1.8rem] ${
                    isFocused ? "opacity-100 blur-0" : "opacity-45 blur-[2px]"
                  }`}
                >
                  <div
                    key={runState.sessionId}
                    ref={caretRef}
                    aria-hidden="true"
                    className="caret-gliding caret-idle pointer-events-none absolute left-0 top-0 z-10 w-[2.5px] rounded-full"
                    style={{ height: "38px" }}
                  />

                  {runState.words.map((word, wordIdx) => (
                    <LessonWordItem
                      key={wordIdx}
                      word={word}
                      index={wordIdx}
                      registerRef={registerWordRef}
                    />
                  ))}
                </div>

                {!isFocused && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center">
                    <span className="inline-flex items-center gap-2 rounded-lg border border-theme-border bg-bg-card px-4 py-2 font-mono text-sm text-text-active">
                      Click anywhere or press any key to focus
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-theme-border/70 pt-3 font-mono text-xs text-text-untyped">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>Target keys:</span>
                  {activeLesson.focusChars.slice(0, 12).map((ch) => (
                    <kbd
                      key={ch}
                      className="rounded border border-theme-border bg-bg-card-alt px-1.5 py-0.5 text-[11px] text-text-active"
                    >
                      {ch}
                    </kbd>
                  ))}
                  {activeLesson.focusChars.length > 12 && (
                    <span className="text-[11px]">
                      +{activeLesson.focusChars.length - 12} more
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="learn-restart-inline"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => startLesson(activeLesson.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-text-untyped transition-colors hover:bg-bg-card hover:text-accent cursor-pointer"
                >
                  <span>Restart Lesson (Tab / Esc)</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Visual Interactive Finger-Placement Keyboard Guide */}
        <FingerKeyboardGuide
          allowedChars={activeLesson.allowedChars}
          focusChars={activeLesson.focusChars}
          nextChar={nextChar}
          pressedFlash={pressedFlash}
          isFinished={status === "finished"}
        />
      </main>

      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 font-mono text-xs text-text-untyped">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span>
            <kbd className="rounded border border-theme-border bg-bg-card px-1.5 py-0.5 text-text-active/85">
              tab
            </kbd>{" "}
            /{" "}
            <kbd className="rounded border border-theme-border bg-bg-card px-1.5 py-0.5 text-text-active/85">
              esc
            </kbd>{" "}
            - restart lesson
          </span>
          <span>keep thumbs over Spacebar and return fingers to F &amp; J</span>
        </div>

        <span className="hidden sm:inline text-text-untyped/80">
          12-lesson touch-typing path
        </span>
      </footer>
    </div>
  );
}
