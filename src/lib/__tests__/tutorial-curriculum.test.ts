import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FINGER_LEGEND_ORDER,
  QWERTY_KEYBOARD_ROWS,
  TUTORIAL_LESSONS,
  assertValidLessonTokens,
  generateLessonContent,
  getAllowedCharsForLesson,
  getFingerInstruction,
  getKeySpecForChar,
  isTokenAllowedForLesson,
} from "../tutorial-curriculum.ts";
import {
  createEmptyTutorialProgress,
  extractTutorialProgressFromPreferences,
  getUserTutorialProgress,
  isLessonUnlocked,
  mergeTutorialProgress,
  recordLessonAttempt,
  sanitizeTutorialProgress,
  saveUserTutorialProgress,
  type TutorialProgressDatabaseClient,
} from "../tutorial-progress.ts";

function makeDeterministicRng(seed = 1337): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const EXPECTED_ALLOWED_SETS: Record<number, string[]> = {
  1: ["a", "s", "d", "f", "g"],
  2: ["a", "s", "d", "f", "g"],
  3: [";", ",", "l", "k", "j", "h"],
  4: ["a", "s", "d", "f", "g", ";", "l", "k", "j", "h"],
  5: ["q", "w", "e", "r", "t"],
  6: ["a", "s", "d", "f", "g", "l", "k", "j", "h", "q", "w", "e", "r", "t"],
  7: ["p", "o", "i", "u", "y"],
  8: ["l", "k", "j", "h", "q", "w", "e", "r", "t", "p", "o", "i", "u", "y"],
  9: [".", ",", "m", "n", "b"],
  10: [
    "l",
    "k",
    "j",
    "h",
    "q",
    "w",
    "e",
    "r",
    "t",
    "p",
    "o",
    "i",
    "u",
    "y",
    "m",
    "n",
    "b",
    ".",
    ",",
  ],
  11: ["z", "x", "c", "v"],
  12: [
    "a",
    "s",
    "d",
    "f",
    "g",
    "l",
    "k",
    "j",
    "h",
    "q",
    "w",
    "e",
    "r",
    "t",
    "p",
    "o",
    "i",
    "u",
    "y",
    "m",
    "n",
    "b",
    "z",
    "x",
    "c",
    "v",
  ],
};

describe("tutorial 12-lesson curriculum & strict content generators", () => {
  it("defines exactly 12 sequential lessons with non-empty metadata", () => {
    assert.equal(TUTORIAL_LESSONS.length, 12);
    for (let i = 0; i < TUTORIAL_LESSONS.length; i++) {
      const lesson = TUTORIAL_LESSONS[i];
      assert.equal(lesson.id, i + 1);
      assert.ok(lesson.title.length > 0);
      assert.ok(lesson.description.length > 0);
      assert.deepEqual(
        [...lesson.allowedChars].sort(),
        [...EXPECTED_ALLOWED_SETS[lesson.id]].sort()
      );
    }
  });

  it("all odd lessons (1, 3, 5, 7, 9, 11) repeat their exact key sequence 30 times", () => {
    const expectedOddCycles: Record<number, { cycle: string; totalChars: number }> = {
      1: { cycle: "asdfg", totalChars: 150 },
      3: { cycle: ";,lkjh", totalChars: 180 },
      5: { cycle: "qwert", totalChars: 150 },
      7: { cycle: "poiuy", totalChars: 150 },
      9: { cycle: ".,mnb", totalChars: 150 },
      11: { cycle: "zxcv", totalChars: 120 },
    };

    for (const [idStr, expected] of Object.entries(expectedOddCycles)) {
      const lessonId = Number(idStr);
      const allowed = new Set(EXPECTED_ALLOWED_SETS[lessonId]);
      const tokens = generateLessonContent(lessonId, {
        rng: makeDeterministicRng(lessonId * 17),
      });

      assert.equal(tokens.length, 30);
      assert.equal(tokens.join("").length, expected.totalChars);

      for (const token of tokens) {
        assert.equal(
          token,
          expected.cycle,
          `Lesson ${lessonId} expected "${expected.cycle}", got "${token}"`
        );
        for (const ch of token) {
          assert.ok(allowed.has(ch));
        }
      }
    }
  });

  it("Lesson 2 generates only words made from {a, s, d, f, g} including curated + procedural words", () => {
    const allowed = new Set(["a", "s", "d", "f", "g"]);
    const tokens = generateLessonContent(2, {
      count: 40,
      rng: makeDeterministicRng(7),
    });
    assert.equal(tokens.length, 40);
    for (const word of tokens) {
      assert.ok(word.length >= 1);
      for (const ch of word) {
        assert.ok(allowed.has(ch), `Lesson 2 leaked char "${ch}" in "${word}"`);
      }
    }
  });

  it("Lesson 4 excludes semicolon by default, uses both home-row hands, and supports explicit semicolon option", () => {
    const lesson1Set = new Set(["a", "s", "d", "f", "g"]);
    const lesson3Letters = new Set(["l", "k", "j", "h"]);
    const defaultTokens = generateLessonContent(4, {
      count: 30,
      rng: makeDeterministicRng(15),
    });

    assert.equal(defaultTokens.length, 30);
    for (const word of defaultTokens) {
      assert.ok(!word.includes(";"), `Default Lesson 4 included ';' in "${word}"`);
      assert.ok(
        isTokenAllowedForLesson(word, 4, { includeSemicolon: false }),
        `Invalid default Lesson 4 word "${word}"`
      );
      const hasLeft = word.split("").some((c) => lesson1Set.has(c));
      const hasRight = word.split("").some((c) => lesson3Letters.has(c));
      assert.ok(hasLeft && hasRight, `Expected cross-hand word, got "${word}"`);
    }

    const semicolonTokens = generateLessonContent(4, {
      count: 25,
      includeSemicolon: true,
      rng: makeDeterministicRng(15),
    });
    assert.ok(semicolonTokens.some((t) => t.endsWith(";")));
    for (const token of semicolonTokens) {
      assert.ok(isTokenAllowedForLesson(token, 4, { includeSemicolon: true }));
    }
  });

  it("Lessons 3 through 12 never leak any character outside each lesson allowlist across repeated draws", () => {
    for (let lessonId = 1; lessonId <= 12; lessonId++) {
      const strictAllowed = new Set(EXPECTED_ALLOWED_SETS[lessonId]);
      const tokens = generateLessonContent(lessonId, {
        count: lessonId === 1 ? 30 : 40,
        includePunctuation: lessonId === 10,
        rng: makeDeterministicRng(lessonId * 101),
      });

      assert.ok(tokens.length > 0);
      for (const token of tokens) {
        assert.ok(token.length > 0);
        for (const ch of token) {
          assert.ok(
            strictAllowed.has(ch),
            `Lesson ${lessonId} leaked forbidden char "${ch}" in "${token}"`
          );
        }
      }

      // Specific isolation invariants:
      if (lessonId === 8) {
        for (const forbidden of ["a", "s", "d", "f", "g", ";", "m", "n", "b", "z", "x", "c", "v"]) {
          assert.ok(
            !tokens.join("").includes(forbidden),
            `Lesson 8 leaked excluded letter "${forbidden}"`
          );
        }
      }
      if (lessonId === 10) {
        for (const forbidden of ["a", "s", "d", "f", "g", ";", "z", "x", "c", "v"]) {
          assert.ok(
            !tokens.join("").includes(forbidden),
            `Lesson 10 leaked excluded letter "${forbidden}"`
          );
        }
      }
    }

    // Lesson 10 with punctuation off must also exclude comma & period
    const noPunctL10 = generateLessonContent(10, {
      count: 35,
      includePunctuation: false,
      rng: makeDeterministicRng(88),
    });
    assert.ok(!noPunctL10.join("").includes(","));
    assert.ok(!noPunctL10.join("").includes("."));
  });

  it("assertValidLessonTokens throws on leaked out-of-curriculum tokens", () => {
    assert.throws(
      () => assertValidLessonTokens(1, ["a", "f", "x"]),
      /out-of-curriculum token/
    );
    assert.throws(
      () => assertValidLessonTokens(8, ["hello", "salad"]),
      /out-of-curriculum token/
    );
    assert.equal(
      isTokenAllowedForLesson("foo;bar", 4, { includeSemicolon: true }),
      false
    );
    assert.deepEqual(getAllowedCharsForLesson(3), [";", ",", "l", "k", "j", "h"]);
  });

  it("maps every lesson character to accurate QWERTY fingers, anchors, reach keys, and Spacebar", () => {
    assert.equal(FINGER_LEGEND_ORDER.length, 9);
    const allSpecKeys = QWERTY_KEYBOARD_ROWS.flat();
    assert.ok(allSpecKeys.length >= 30);

    const fInst = getFingerInstruction("f");
    assert.equal(fInst?.finger, "left-index");
    assert.equal(fInst?.hand, "left");
    assert.equal(fInst?.row, "home");
    assert.equal(fInst?.isAnchor, true);
    assert.match(fInst?.instruction ?? "", /Left Index Finger for F/);

    const jInst = getFingerInstruction("J");
    assert.equal(jInst?.finger, "right-index");
    assert.equal(jInst?.hand, "right");
    assert.equal(jInst?.row, "home");
    assert.equal(jInst?.isAnchor, true);

    assert.equal(getFingerInstruction("g")?.isReach, true);
    assert.equal(getFingerInstruction("t")?.row, "top");
    assert.equal(getFingerInstruction("t")?.isReach, true);
    assert.equal(getFingerInstruction("h")?.isReach, true);
    assert.equal(getFingerInstruction("y")?.isReach, true);
    assert.equal(getFingerInstruction("b")?.finger, "left-index");
    assert.equal(getFingerInstruction("b")?.row, "bottom");
    assert.equal(getFingerInstruction("n")?.finger, "right-index");
    assert.equal(getFingerInstruction("n")?.row, "bottom");
    assert.equal(getFingerInstruction(";")?.finger, "right-pinky");
    assert.equal(getFingerInstruction(",")?.finger, "right-middle");
    assert.equal(getFingerInstruction(".")?.finger, "right-ring");

    const spaceInst = getFingerInstruction(" ");
    assert.equal(spaceInst?.finger, "thumbs");
    assert.equal(spaceInst?.hand, "both");
    assert.equal(spaceInst?.row, "space");

    const bkspInst = getFingerInstruction("Backspace");
    assert.equal(bkspInst?.finger, "right-pinky");
    assert.equal(bkspInst?.hand, "right");
    assert.equal(bkspInst?.row, "backspace");

    assert.equal(getKeySpecForChar("z")?.finger, "left-pinky");
    assert.equal(getKeySpecForChar("p")?.finger, "right-pinky");
  });
});

describe("tutorial progress persistence & unlock state", () => {
  it("tracks guided unlocks, Free Mode bypass, and conflict-free progress merging", () => {
    let state = createEmptyTutorialProgress();
    assert.equal(isLessonUnlocked(state, 1), true);
    assert.equal(isLessonUnlocked(state, 2), false);

    // Accuracy below threshold does not complete or unlock Lesson 2
    const failRes = recordLessonAttempt(state, {
      lessonId: 1,
      wpm: 25,
      accuracy: 72,
    });
    state = failRes.nextState;
    assert.equal(failRes.passed, false);
    assert.equal(state.lessons[1]?.attempts, 1);
    assert.equal(state.lessons[1]?.completed, false);
    assert.equal(isLessonUnlocked(state, 2), false);

    // Passing Lesson 1 completes it and unlocks Lesson 2
    const passRes = recordLessonAttempt(state, {
      lessonId: 1,
      wpm: 38,
      accuracy: 94,
    });
    state = passRes.nextState;
    assert.equal(passRes.passed, true);
    assert.equal(passRes.firstCompletion, true);
    assert.equal(state.lessons[1]?.completed, true);
    assert.equal(state.lessons[1]?.bestWpm, 38);
    assert.equal(isLessonUnlocked(state, 2), true);
    assert.equal(isLessonUnlocked(state, 3), false);

    // Free Mode unlocks all 12 lessons immediately
    state = { ...state, freeMode: true };
    assert.equal(isLessonUnlocked(state, 12), true);

    // Merging untouched primary against server progress preserves remote currentLessonId
    const sanitized = sanitizeTutorialProgress({
      lessons: {
        1: { completed: true, bestWpm: 45, bestAccuracy: 96, attempts: 2 },
        99: { completed: true, bestWpm: 200 },
      },
      currentLessonId: 5,
    });
    assert.equal(sanitized.lessons[99], undefined);
    const merged = mergeTutorialProgress(createEmptyTutorialProgress(), sanitized);
    assert.equal(merged.currentLessonId, 5);
    assert.equal(merged.lessons[1]?.bestWpm, 45);
  });

  it("persists tutorialProgress inside User.preferencesJson without clobbering existing keys", async () => {
    let storedPrefs: Record<string, unknown> = { theme: "evergreen" };
    const mockDb: TutorialProgressDatabaseClient = {
      user: {
        findUnique: async () => ({ preferencesJson: storedPrefs }),
        update: async ({ data }) => {
          storedPrefs = data.preferencesJson as Record<string, unknown>;
          return { preferencesJson: storedPrefs };
        },
      },
    };

    const incoming = recordLessonAttempt(createEmptyTutorialProgress(), {
      lessonId: 1,
      wpm: 41,
      accuracy: 97,
      nowIso: "2026-12-13T12:00:00.000Z",
    }).nextState;

    const saved = await saveUserTutorialProgress(mockDb, "user_1", incoming);
    assert.ok(saved);
    assert.equal(saved.lessons[1]?.bestWpm, 41);
    assert.equal(storedPrefs.theme, "evergreen");

    const loaded = await getUserTutorialProgress(mockDb, "user_1");
    assert.equal(loaded?.lessons[1]?.completed, true);
    assert.equal(
      extractTutorialProgressFromPreferences(storedPrefs).lessons[1]?.bestAccuracy,
      97
    );
  });
});
