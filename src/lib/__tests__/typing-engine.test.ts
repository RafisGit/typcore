import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ENGLISH_1K_WORDS,
  JAVASCRIPT_WORDS,
  PYTHON_WORDS,
  SQL_WORDS,
  TOP_200_WORDS,
  WORD_LIST_BY_LANGUAGE,
  generateWords,
  parseCustomText,
} from "../words.ts";
import { QUOTES, filterQuotes, getRandomQuote, quoteToWords } from "../quotes.ts";
import {
  DEFAULT_THEME_ID,
  FREE_THEMES,
  MILESTONE_THEMES,
  THEMES,
  getNewlyUnlockedThemes,
  getThemeById,
  getUnlockedThemeIds,
  isMilestoneUnlockEligibleResult,
  isMilestoneUnlockEligibleSavedRun,
  isThemeUnlocked,
  resolveAllowedThemeId,
} from "../themes.ts";
import {
  HIDDEN_INPUT_SENTINEL,
  classifyBeforeInput,
  classifyInputChange,
  extractCommittedInputText,
  keyboardEventToAction,
} from "../input-bridge.ts";
import {
  MAX_EXTRA_CHARS,
  applyInputAction,
  calculateConsistency,
  calculateTestResult,
  countCorrectCharsForWpm,
  createEngineState,
  getWordCharacterTokens,
  type TestConfig,
} from "../typing-engine.ts";
import { computeViewportScrollState } from "../viewport-scroll.ts";

const BASE_TIME_CONFIG: TestConfig = {
  mode: "time",
  timeSeconds: 15,
  wordCount: 25,
  punctuation: false,
  numbers: false,
  quoteLength: "all",
};

const BASE_WORDS_CONFIG: TestConfig = {
  mode: "words",
  timeSeconds: 30,
  wordCount: 10,
  punctuation: false,
  numbers: false,
  quoteLength: "all",
};

describe("word generation & modifiers", () => {
  it("contains exactly 200 unique common English words", () => {
    assert.equal(TOP_200_WORDS.length, 200);
    assert.equal(new Set(TOP_200_WORDS).size, 200);
    for (const word of TOP_200_WORDS) {
      assert.match(word, /^[a-z]+$/);
    }
  });

  it("generates requested word counts without consecutive duplicates", () => {
    const words = generateWords(100);
    assert.equal(words.length, 100);
    for (let i = 1; i < words.length; i++) {
      assert.notEqual(words[i], words[i - 1]);
      assert.ok((TOP_200_WORDS as readonly string[]).includes(words[i]));
    }
  });

  it("handles zero or negative counts safely", () => {
    assert.deepEqual(generateWords(0), []);
    assert.deepEqual(generateWords(-5), []);
  });

  it("injects punctuation and capitalization when punctuation modifier is enabled", () => {
    const words = generateWords(80, { punctuation: true });
    assert.equal(words.length, 80);
    assert.match(words[0], /^[A-Z]/);
    const hasPunct = words.some((w) => /[.,?!:;"']/.test(w));
    assert.ok(hasPunct);
  });

  it("injects numeric tokens when numbers modifier is enabled (with and without punctuation)", () => {
    const numOnly = generateWords(120, { numbers: true });
    assert.equal(numOnly.length, 120);
    assert.ok(numOnly.some((w) => /^\d+$/.test(w)));

    const numAndPunct = generateWords(120, { numbers: true, punctuation: true });
    assert.equal(numAndPunct.length, 120);
    assert.ok(numAndPunct.some((w) => /^\d+[.,?!]?$/.test(w)));
  });

  it("parses custom prose and code snippets cleanly", () => {
    const tokens = parseCustomText("  const sum = (a, b) =>\n  a + b;\n");
    assert.deepEqual(tokens, ["const", "sum", "=", "(a,", "b)", "=>", "a", "+", "b;"]);

    const normalized = parseCustomText(
      "\u201CHello,\u201D she said\u2014it\u2019s\u00A0a\u200B test\u2026"
    );
    assert.deepEqual(normalized, ['"Hello,"', "she", "said-it's", "a", "test..."]);
  });

  it("supports english_1k and programming/SQL word generators with modifiers", () => {
    assert.equal(ENGLISH_1K_WORDS.length, 1000);
    assert.equal(new Set(ENGLISH_1K_WORDS).size, 1000);
    for (const word of ENGLISH_1K_WORDS) {
      assert.match(word, /^[a-z]+$/);
    }

    const eng1kRun = generateWords(80, { language: "english_1k" });
    assert.equal(eng1kRun.length, 80);
    for (let i = 1; i < eng1kRun.length; i++) {
      assert.notEqual(eng1kRun[i], eng1kRun[i - 1]);
      assert.ok((ENGLISH_1K_WORDS as readonly string[]).includes(eng1kRun[i]));
    }

    const codeSets = [
      ["python", PYTHON_WORDS],
      ["javascript", JAVASCRIPT_WORDS],
      ["sql", SQL_WORDS],
    ] as const;

    for (const [lang, expectedPool] of codeSets) {
      assert.ok(expectedPool.length >= 80, `${lang} token pool should be rich`);
      assert.equal(new Set(expectedPool).size, expectedPool.length);
      for (const token of expectedPool) {
        assert.match(token, /^[\x21-\x7E]+$/);
      }

      const generated = generateWords(60, { language: lang });
      assert.equal(generated.length, 60);
      for (let i = 0; i < generated.length; i++) {
        assert.ok(WORD_LIST_BY_LANGUAGE[lang].includes(generated[i]));
        if (i > 0) assert.notEqual(generated[i], generated[i - 1]);
      }

      const withMods = generateWords(80, {
        language: lang,
        punctuation: true,
        numbers: true,
      });
      assert.equal(withMods.length, 80);
      assert.ok(withMods.some((tok) => /\d+/.test(tok)));
      if (lang === "python") {
        // Code punctuation preserves keyword casing (e.g. "def" never becomes "Def")
        assert.ok(!withMods.some((tok) => tok === "Def" || tok === "Self"));
      }
    }
  });
});

describe("quotes dataset", () => {
  it("provides 30+ printable ASCII quotes across short, medium, and long tiers", () => {
    assert.ok(QUOTES.length >= 30);
    const tiers = new Set(QUOTES.map((q) => q.length));
    assert.ok(tiers.has("short"));
    assert.ok(tiers.has("medium"));
    assert.ok(tiers.has("long"));

    for (const quote of QUOTES) {
      assert.ok(quote.author.trim().length > 0);
      assert.match(quote.text, /^[\x20-\x7E]+$/);
      assert.ok(quoteToWords(quote).length >= 4);
    }

    const shortQuote = getRandomQuote("short");
    assert.equal(shortQuote.length, "short");

    const progMedium = filterQuotes({ length: "medium", topic: "programming" });
    assert.ok(progMedium.length > 0);
    assert.ok(progMedium.every((q) => q.length === "medium" && q.topic === "programming"));

    const litMatches = filterQuotes({ topic: "literature", query: "tolkien" });
    assert.ok(litMatches.some((q) => q.author.includes("Tolkien")));
  });
});

describe("typing engine character states and navigation", () => {
  it("tracks untyped, correct, incorrect, extra, and missed states", () => {
    const activeTokens = getWordCharacterTokens("hello", "helxoab", false);
    assert.deepEqual(
      activeTokens.tokens.map((t) => t.state),
      [
        "correct",
        "correct",
        "correct",
        "incorrect",
        "correct",
        "extra",
        "extra",
      ]
    );
    assert.equal(activeTokens.hasError, true);

    const submittedWithSkipped = getWordCharacterTokens("hello", "he", true);
    assert.deepEqual(
      submittedWithSkipped.tokens.map((t) => t.state),
      ["correct", "correct", "missed", "missed", "missed"]
    );
    assert.equal(submittedWithSkipped.hasError, true);

    const untypedTokens = getWordCharacterTokens("hi", "", false);
    assert.deepEqual(
      untypedTokens.tokens.map((t) => t.state),
      ["untyped", "untyped"]
    );
    assert.equal(untypedTokens.hasError, false);
  });

  it("caps extra characters per word at MAX_EXTRA_CHARS", () => {
    const state = createEngineState(["the"]);
    for (let i = 0; i < 30; i++) {
      applyInputAction(state, { type: "char", char: "x" }, "time");
    }
    assert.equal(state.typedWords[0].length, 3 + MAX_EXTRA_CHARS);
  });

  it("handles Backspace, Ctrl/Alt+Backspace, and jumping back to errored words", () => {
    const state = createEngineState(["the", "cat", "dog"]);

    for (const ch of "the") {
      applyInputAction(state, { type: "char", char: ch }, "words");
    }
    applyInputAction(state, { type: "space" }, "words");
    assert.equal(state.currentWordIndex, 1);

    applyInputAction(
      state,
      { type: "backspace", wholeWord: false },
      "words"
    );
    assert.equal(state.currentWordIndex, 1);

    for (const ch of "ca") {
      applyInputAction(state, { type: "char", char: ch }, "words");
    }
    applyInputAction(state, { type: "space" }, "words");
    assert.equal(state.currentWordIndex, 2);

    applyInputAction(
      state,
      { type: "backspace", wholeWord: false },
      "words"
    );
    assert.equal(state.currentWordIndex, 1);
    assert.equal(state.typedWords[1], "ca");

    applyInputAction(state, { type: "backspace", wholeWord: true }, "words");
    assert.equal(state.typedWords[1], "");
    assert.equal(state.currentWordIndex, 1);

    applyInputAction(state, { type: "char", char: "c" }, "words");
    applyInputAction(state, { type: "space" }, "words");
    assert.equal(state.currentWordIndex, 2);
    applyInputAction(state, { type: "backspace", wholeWord: true }, "words");
    assert.equal(state.currentWordIndex, 1);
    assert.equal(state.typedWords[1], "");
  });

  it("completes quote and custom modes identically to finite word modes", () => {
    for (const mode of ["words", "quote", "custom"] as const) {
      const state = createEngineState(["Hello,", "world!"]);
      for (const ch of "Hello,") {
        applyInputAction(state, { type: "char", char: ch }, mode);
      }
      applyInputAction(state, { type: "space" }, mode);
      for (const ch of "world") {
        const step = applyInputAction(state, { type: "char", char: ch }, mode);
        assert.equal(step.completedTest, false);
      }
      const finalStep = applyInputAction(
        state,
        { type: "char", char: "!" },
        mode
      );
      assert.equal(finalStep.completedTest, true);
    }
  });

  it("ignores leading space on an empty word and finishes on Space with typo", () => {
    const state = createEngineState(["the", "cat"]);

    const leadingSpace = applyInputAction(state, { type: "space" }, "words");
    assert.equal(leadingSpace.startedTest, false);
    assert.equal(state.currentWordIndex, 0);

    for (const ch of "the") {
      applyInputAction(state, { type: "char", char: ch }, "words");
    }
    applyInputAction(state, { type: "space" }, "words");

    for (const ch of "cax") {
      applyInputAction(state, { type: "char", char: ch }, "words");
    }
    const endSpace = applyInputAction(state, { type: "space" }, "words");
    assert.equal(endSpace.completedTest, true);

    const res = calculateTestResult(state, 10_000, BASE_WORDS_CONFIG);
    assert.equal(res.characters.correct, 5);
    assert.equal(res.characters.incorrect, 1);
  });

  it("completes finite mode when Backspace fixes an extra-char typo on final word without trailing space credit", () => {
    const state = createEngineState(["the", "cat"]);

    for (const ch of "the") {
      applyInputAction(state, { type: "char", char: ch }, "words");
    }
    applyInputAction(state, { type: "space" }, "words");

    // Simulate extra-char state on final word (e.g. mobile batch/autocorrect overshoot)
    state.typedWords[1] = "catx";
    state.totalKeystrokes += 4;
    state.correctKeystrokes += 3;

    const backStep = applyInputAction(
      state,
      { type: "backspace", wholeWord: false },
      "words"
    );
    assert.equal(backStep.completedTest, true);
    assert.equal(state.typedWords[1], "cat");

    const res = calculateTestResult(state, 12_000, BASE_WORDS_CONFIG);
    assert.equal(res.completedWords, 2);
    assert.equal(res.correctSpaces, 1);
    assert.equal(res.correctCharsForWpm, 7);

    // Verify no phantom trailing space even if last word is cleanly submitted via spacebar
    const altState = createEngineState(["the", "cat"]);
    for (const ch of "the") {
      applyInputAction(altState, { type: "char", char: ch }, "words");
    }
    applyInputAction(altState, { type: "space" }, "words");
    for (const ch of "cat") {
      applyInputAction(altState, { type: "char", char: ch }, "words");
    }
    altState.currentWordIndex = 2;
    assert.equal(countCorrectCharsForWpm(altState, "words"), 7);
    const altRes = calculateTestResult(altState, 12_000, BASE_WORDS_CONFIG);
    assert.equal(altRes.correctSpaces, 1);
  });

  it("calculates Net WPM, Raw WPM, Accuracy %, and telemetry consistency", () => {
    const state = createEngineState(["alpha", "bravo", "charlie"]);

    for (const ch of "alpha") {
      applyInputAction(state, { type: "char", char: ch }, "time");
    }
    applyInputAction(state, { type: "space" }, "time");

    for (const ch of "brxvox") {
      applyInputAction(state, { type: "char", char: ch }, "time");
    }
    applyInputAction(state, { type: "space" }, "time");

    for (const ch of "ch") {
      applyInputAction(state, { type: "char", char: ch }, "time");
    }

    assert.equal(countCorrectCharsForWpm(state, "time"), 12);

    const result = calculateTestResult(state, 15_000, BASE_TIME_CONFIG, {
      telemetry: [
        { second: 1, wpm: 60, rawWpm: 60, errorsCount: 0 },
        { second: 2, wpm: 60, rawWpm: 60, errorsCount: 1 },
        { second: 3, wpm: 60, rawWpm: 60, errorsCount: 0 },
      ],
    });

    assert.equal(result.characters.correct, 11);
    assert.equal(result.characters.incorrect, 1);
    assert.equal(result.characters.extra, 1);
    assert.equal(result.characters.missed, 0);
    assert.equal(result.netWpm, 10);
    assert.equal(result.rawWpm, 12);
    assert.equal(result.accuracy, 87);
    assert.equal(result.consistency, 100);
  });

  it("calculates CV-based consistency accurately for steady vs uneven typing", () => {
    const steady = calculateConsistency([
      { second: 1, wpm: 60, rawWpm: 60, errorsCount: 0 },
      { second: 2, wpm: 62, rawWpm: 60, errorsCount: 0 },
      { second: 3, wpm: 61, rawWpm: 60, errorsCount: 0 },
    ]);
    assert.equal(steady, 100);

    const varied = calculateConsistency([
      { second: 1, wpm: 40, rawWpm: 24, errorsCount: 0 },
      { second: 2, wpm: 60, rawWpm: 96, errorsCount: 1 },
      { second: 3, wpm: 50, rawWpm: 48, errorsCount: 0 },
      { second: 4, wpm: 65, rawWpm: 108, errorsCount: 0 },
      { second: 5, wpm: 55, rawWpm: 36, errorsCount: 1 },
    ]);
    assert.equal(varied, 46);

    assert.equal(calculateConsistency([]), 0);
  });

  it("counts skipped letters and reports hadError cleanly", () => {
    const state = createEngineState(["world", "end"]);
    const ok = applyInputAction(state, { type: "char", char: "w" }, "words");
    assert.equal(ok.hadError, false);
    applyInputAction(state, { type: "space" }, "words");

    const err = applyInputAction(state, { type: "char", char: "x" }, "words");
    assert.equal(err.hadError, true);
    applyInputAction(state, { type: "backspace", wholeWord: true }, "words");

    for (const ch of "end") {
      applyInputAction(state, { type: "char", char: ch }, "words");
    }

    const result = calculateTestResult(state, 12_000, BASE_WORDS_CONFIG);
    assert.equal(result.characters.correct, 4);
    assert.equal(result.characters.missed, 4);
  });

  it("handles final-word Backspace completion across quote and custom modes without trailing space", () => {
    for (const mode of ["quote", "custom"] as const) {
      const state = createEngineState(["code", "end"]);
      for (const ch of "code") {
        applyInputAction(state, { type: "char", char: ch }, mode);
      }
      applyInputAction(state, { type: "space" }, mode);
      state.typedWords[1] = "endx";
      state.totalKeystrokes += 4;
      state.correctKeystrokes += 3;

      const back = applyInputAction(
        state,
        { type: "backspace", wholeWord: false },
        mode
      );
      assert.equal(back.completedTest, true);
      const res = calculateTestResult(state, 10_000, {
        ...BASE_WORDS_CONFIG,
        mode,
      });
      assert.equal(res.completedWords, 2);
      assert.equal(res.correctSpaces, 1);
      assert.equal(res.correctCharsForWpm, 8);
    }
  });
});

describe("mobile virtual keyboard & IME input bridge", () => {
  it("strips hidden sentinel safely, supports swipe batches, blocks paste, and defers IME composition", () => {
    assert.equal(
      extractCommittedInputText(`${HIDDEN_INPUT_SENTINEL}hello`),
      "hello"
    );
    assert.equal(
      extractCommittedInputText(`hello${HIDDEN_INPUT_SENTINEL}`),
      "hello"
    );
    assert.equal(extractCommittedInputText(HIDDEN_INPUT_SENTINEL), "");

    assert.equal(classifyBeforeInput("insertFromPaste", false), "block_paste");
    assert.equal(classifyBeforeInput("insertFromDrop", false), "block_paste");
    assert.equal(
      classifyBeforeInput("deleteContentBackward", false),
      "backspace_char"
    );
    assert.equal(
      classifyBeforeInput("deleteWordBackward", false),
      "backspace_word"
    );
    assert.equal(classifyBeforeInput("deleteContentBackward", true), "allow");

    assert.deepEqual(
      classifyInputChange({
        rawValue: `${HIDDEN_INPUT_SENTINEL}你`,
        inputType: "insertCompositionText",
        isComposingState: true,
        eventIsComposing: true,
      }),
      { kind: "defer" }
    );

    assert.deepEqual(
      classifyInputChange({
        rawValue: "",
        inputType: "deleteContentBackward",
        isComposingState: false,
        eventIsComposing: false,
      }),
      { kind: "backspace", wholeWord: false }
    );

    assert.deepEqual(
      classifyInputChange({
        rawValue: `${HIDDEN_INPUT_SENTINEL}autocorrect `,
        inputType: "insertReplacementText",
        isComposingState: false,
        eventIsComposing: false,
      }),
      { kind: "commit", text: "autocorrect " }
    );

    assert.deepEqual(
      classifyInputChange({
        rawValue: `${HIDDEN_INPUT_SENTINEL}pasted`,
        inputType: "insertFromPaste",
        isComposingState: false,
        eventIsComposing: false,
      }),
      { kind: "ignore" }
    );

    assert.equal(
      keyboardEventToAction({
        key: "Process",
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        hasAltGraph: false,
      }),
      null
    );
    assert.deepEqual(
      keyboardEventToAction({
        key: "Backspace",
        ctrlKey: true,
        altKey: false,
        metaKey: false,
        hasAltGraph: false,
      }),
      { type: "backspace", wholeWord: true }
    );
  });
});

describe("3-line viewport scroll & breakpoint alignment", () => {
  it("keeps 3-line height stable and snaps scrollOffset cleanly to whole row steps across resizes and wrapped tokens", () => {
    const row0 = computeViewportScrollState({
      baseTop: 0,
      lineHeight: 35,
      lineStep: 47,
      activeCaretTop: 0,
      prevScrollOffset: 0,
    });
    assert.deepEqual(row0, { viewportHeight: 129, scrollOffset: 0 });

    // Advancing to row 2 (zero-indexed) scrolls smoothly by exactly 1 lineStep
    const row2 = computeViewportScrollState({
      baseTop: 0,
      lineHeight: 35,
      lineStep: 47,
      activeCaretTop: 94,
      prevScrollOffset: 0,
    });
    assert.deepEqual(row2, { viewportHeight: 129, scrollOffset: 47 });

    // Breakpoint shift increases lineHeight to 39 / lineStep to 51 while on wrapped row 3:
    // re-snaps prevScrollOffset cleanly onto an exact whole multiple of the new lineStep
    const resizedRow3 = computeViewportScrollState({
      baseTop: 0,
      lineHeight: 39,
      lineStep: 51,
      activeCaretTop: 153,
      prevScrollOffset: 94,
    });
    assert.deepEqual(resizedRow3, { viewportHeight: 141, scrollOffset: 102 });
  });
});

describe("themes", () => {
  it("defines 3 free themes and 4 milestone reward themes with complete CSS tokens", () => {
    assert.equal(THEMES.length, 7);
    assert.equal(FREE_THEMES.length, 3);
    assert.equal(MILESTONE_THEMES.length, 4);
    assert.deepEqual(
      THEMES.map((t) => t.id),
      [
        "monkeytype",
        "evergreen",
        "amber",
        "nebula",
        "abyss",
        "royal-gold",
        "supernova",
      ]
    );
    assert.deepEqual(
      MILESTONE_THEMES.map((t) => [t.id, t.requiredWpm]),
      [
        ["nebula", 40],
        ["abyss", 60],
        ["royal-gold", 80],
        ["supernova", 100],
      ]
    );
    for (const theme of THEMES) {
      assert.ok(theme.colors.bgMain.startsWith("#"));
      assert.ok(theme.colors.bgCard.startsWith("#"));
      assert.ok(theme.colors.accent.startsWith("#"));
      assert.ok(theme.colors.caret.startsWith("#"));
      assert.ok(theme.colors.textTyped.startsWith("#"));
      assert.ok(theme.colors.textActive.startsWith("#"));
      assert.ok(theme.colors.textUntyped.startsWith("#"));
      assert.ok(theme.colors.error.startsWith("#"));
      assert.ok(theme.colors.border.startsWith("#"));
      assert.ok(theme.colors.glowAccent.length > 0);
    }
    assert.equal(getThemeById("serika-dark").id, "monkeytype");
    assert.equal(getThemeById("non-existent").id, DEFAULT_THEME_ID);
  });

  it("enforces milestone WPM unlock thresholds and guards locked selections", () => {
    assert.deepEqual(getUnlockedThemeIds(0), ["monkeytype", "evergreen", "amber"]);
    assert.deepEqual(getUnlockedThemeIds(39), ["monkeytype", "evergreen", "amber"]);
    assert.equal(isThemeUnlocked("nebula", 39), false);
    assert.equal(resolveAllowedThemeId("nebula", 39), DEFAULT_THEME_ID);

    assert.equal(isThemeUnlocked("nebula", 40), true);
    assert.equal(resolveAllowedThemeId("nebula", 40), "nebula");
    assert.equal(isThemeUnlocked("abyss", 59), false);
    assert.equal(isThemeUnlocked("abyss", 60), true);
    assert.equal(isThemeUnlocked("royal-gold", 80), true);
    assert.equal(isThemeUnlocked("supernova", 99), false);
    assert.equal(isThemeUnlocked("supernova", 100), true);

    assert.deepEqual(
      getNewlyUnlockedThemes(35, 65).map((t) => t.id),
      ["nebula", "abyss"]
    );
    assert.deepEqual(getNewlyUnlockedThemes(65, 62), []);
  });

  it("restricts new local milestone unlocks to valid time (>=15s) or words (>=10w) runs with >=85% accuracy", () => {
    const baseChars = { correct: 75, incorrect: 2, extra: 0, missed: 0 };
    const makeResult = (overrides: {
      mode?: "time" | "words" | "quote" | "custom";
      timeSeconds?: 15 | 30 | 60;
      wordCount?: 10 | 25 | 50;
      netWpm?: number;
      accuracy?: number;
      elapsedMs?: number;
      correctCharsForWpm?: number;
      correctKeystrokes?: number;
      completedWords?: number;
    }) => ({
      netWpm: overrides.netWpm ?? 82,
      accuracy: overrides.accuracy ?? 94,
      elapsedMs: overrides.elapsedMs ?? 15_000,
      correctCharsForWpm: overrides.correctCharsForWpm ?? 75,
      correctKeystrokes: overrides.correctKeystrokes ?? 80,
      completedWords: overrides.completedWords ?? 16,
      config: {
        mode: overrides.mode ?? "time",
        timeSeconds: overrides.timeSeconds ?? 15,
        wordCount: overrides.wordCount ?? 10,
        punctuation: false,
        numbers: false,
        quoteLength: "all" as const,
        language: "english_200" as const,
      },
      characters: baseChars,
    });

    // Standard 15s time run and jitter-boundary completion qualify
    assert.equal(isMilestoneUnlockEligibleResult(makeResult({})), true);
    assert.equal(
      isMilestoneUnlockEligibleResult(makeResult({ elapsedMs: 14_300 })),
      true
    );

    // Aborted/too-short 30s timed run is rejected
    assert.equal(
      isMilestoneUnlockEligibleResult(
        makeResult({ timeSeconds: 30, elapsedMs: 9_000 })
      ),
      false
    );

    // Standard 10-word run with >=85% accuracy and >=30 chars qualifies
    assert.equal(
      isMilestoneUnlockEligibleResult(
        makeResult({
          mode: "words",
          wordCount: 10,
          completedWords: 10,
          elapsedMs: 4_500,
          accuracy: 85,
          correctCharsForWpm: 42,
          correctKeystrokes: 50,
        })
      ),
      true
    );

    // Short custom snippets, quotes, low accuracy (<85%), low char counts, and >260 WPM do not qualify
    assert.equal(
      isMilestoneUnlockEligibleResult(makeResult({ mode: "custom" })),
      false
    );
    assert.equal(
      isMilestoneUnlockEligibleResult(makeResult({ mode: "quote" })),
      false
    );
    assert.equal(
      isMilestoneUnlockEligibleResult(makeResult({ accuracy: 84 })),
      false
    );
    assert.equal(
      isMilestoneUnlockEligibleResult(
        makeResult({ mode: "words", wordCount: 10, completedWords: 10, correctCharsForWpm: 20 })
      ),
      false
    );
    assert.equal(
      isMilestoneUnlockEligibleResult(makeResult({ correctKeystrokes: 15 })),
      false
    );
    assert.equal(
      isMilestoneUnlockEligibleResult(makeResult({ netWpm: 265 })),
      false
    );

    // Saved run helper gates persist/sync paths symmetrically
    assert.equal(
      isMilestoneUnlockEligibleSavedRun({
        mode: "time",
        modeValue: "15",
        wpm: 84,
        accuracy: 92,
        elapsedMs: 15_000,
        keystrokeCount: 90,
      }),
      true
    );
    assert.equal(
      isMilestoneUnlockEligibleSavedRun({
        mode: "custom",
        modeValue: "custom",
        wpm: 110,
        accuracy: 99,
        elapsedMs: 5_000,
        keystrokeCount: 60,
      }),
      false
    );
    assert.equal(
      isMilestoneUnlockEligibleSavedRun({
        mode: "words",
        modeValue: "25",
        wpm: 90,
        accuracy: 80,
        elapsedMs: 14_000,
        keystrokeCount: 120,
      }),
      false
    );
    assert.equal(
      isMilestoneUnlockEligibleSavedRun({
        mode: "time",
        modeValue: "30",
        wpm: 90,
        accuracy: 95,
        isRankedEligible: false,
      }),
      false
    );

    // Pre-existing PB remains backward-compatible
    assert.equal(isThemeUnlocked("royal-gold", 80), true);
  });
});
