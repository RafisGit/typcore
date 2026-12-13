import { TOP_200_WORDS } from "./words.ts";

export type LessonKind = "keys" | "words";

export type FingerId =
  | "left-pinky"
  | "left-ring"
  | "left-middle"
  | "left-index"
  | "thumbs"
  | "right-index"
  | "right-middle"
  | "right-ring"
  | "right-pinky";

export interface FingerMetadata {
  id: FingerId;
  label: string;
  shortLabel: string;
  hand: "left" | "right" | "both";
  /** Accessible accent hue paired with theme variables */
  swatchHex: string;
}

export const FINGER_METADATA: Record<FingerId, FingerMetadata> = {
  "left-pinky": {
    id: "left-pinky",
    label: "Left Pinky",
    shortLabel: "L. Pinky",
    hand: "left",
    swatchHex: "#f43f5e",
  },
  "left-ring": {
    id: "left-ring",
    label: "Left Ring",
    shortLabel: "L. Ring",
    hand: "left",
    swatchHex: "#f97316",
  },
  "left-middle": {
    id: "left-middle",
    label: "Left Middle",
    shortLabel: "L. Mid",
    hand: "left",
    swatchHex: "#eab308",
  },
  "left-index": {
    id: "left-index",
    label: "Left Index",
    shortLabel: "L. Index",
    hand: "left",
    swatchHex: "#22c55e",
  },
  thumbs: {
    id: "thumbs",
    label: "Either Thumb",
    shortLabel: "Thumbs",
    hand: "both",
    swatchHex: "#38bdf8",
  },
  "right-index": {
    id: "right-index",
    label: "Right Index",
    shortLabel: "R. Index",
    hand: "right",
    swatchHex: "#06b6d4",
  },
  "right-middle": {
    id: "right-middle",
    label: "Right Middle",
    shortLabel: "R. Mid",
    hand: "right",
    swatchHex: "#3b82f6",
  },
  "right-ring": {
    id: "right-ring",
    label: "Right Ring",
    shortLabel: "R. Ring",
    hand: "right",
    swatchHex: "#a855f7",
  },
  "right-pinky": {
    id: "right-pinky",
    label: "Right Pinky",
    shortLabel: "R. Pinky",
    hand: "right",
    swatchHex: "#ec4899",
  },
};

export const FINGER_LEGEND_ORDER: readonly FingerId[] = [
  "left-pinky",
  "left-ring",
  "left-middle",
  "left-index",
  "thumbs",
  "right-index",
  "right-middle",
  "right-ring",
  "right-pinky",
];

export interface KeyboardKeySpec {
  char: string;
  label: string;
  finger: FingerId;
  row: "top" | "home" | "bottom" | "space";
  isAnchor?: boolean;
  isReach?: boolean;
  isOutsideCurriculum?: boolean;
}

export const QWERTY_KEYBOARD_ROWS: ReadonlyArray<readonly KeyboardKeySpec[]> = [
  [
    { char: "q", label: "Q", finger: "left-pinky", row: "top" },
    { char: "w", label: "W", finger: "left-ring", row: "top" },
    { char: "e", label: "E", finger: "left-middle", row: "top" },
    { char: "r", label: "R", finger: "left-index", row: "top" },
    { char: "t", label: "T", finger: "left-index", row: "top", isReach: true },
    { char: "y", label: "Y", finger: "right-index", row: "top", isReach: true },
    { char: "u", label: "U", finger: "right-index", row: "top" },
    { char: "i", label: "I", finger: "right-middle", row: "top" },
    { char: "o", label: "O", finger: "right-ring", row: "top" },
    { char: "p", label: "P", finger: "right-pinky", row: "top" },
  ],
  [
    { char: "a", label: "A", finger: "left-pinky", row: "home" },
    { char: "s", label: "S", finger: "left-ring", row: "home" },
    { char: "d", label: "D", finger: "left-middle", row: "home" },
    {
      char: "f",
      label: "F",
      finger: "left-index",
      row: "home",
      isAnchor: true,
    },
    { char: "g", label: "G", finger: "left-index", row: "home", isReach: true },
    { char: "h", label: "H", finger: "right-index", row: "home", isReach: true },
    {
      char: "j",
      label: "J",
      finger: "right-index",
      row: "home",
      isAnchor: true,
    },
    { char: "k", label: "K", finger: "right-middle", row: "home" },
    { char: "l", label: "L", finger: "right-ring", row: "home" },
    { char: ";", label: ";", finger: "right-pinky", row: "home" },
  ],
  [
    { char: "z", label: "Z", finger: "left-pinky", row: "bottom" },
    { char: "x", label: "X", finger: "left-ring", row: "bottom" },
    { char: "c", label: "C", finger: "left-middle", row: "bottom" },
    { char: "v", label: "V", finger: "left-index", row: "bottom" },
    { char: "b", label: "B", finger: "left-index", row: "bottom", isReach: true },
    { char: "n", label: "N", finger: "right-index", row: "bottom", isReach: true },
    { char: "m", label: "M", finger: "right-index", row: "bottom" },
    { char: ",", label: ",", finger: "right-middle", row: "bottom" },
    { char: ".", label: ".", finger: "right-ring", row: "bottom" },
    {
      char: "/",
      label: "/",
      finger: "right-pinky",
      row: "bottom",
      isOutsideCurriculum: true,
    },
  ],
  [{ char: " ", label: "SPACE", finger: "thumbs", row: "space" }],
];

const CHAR_TO_KEY_SPEC = new Map<string, KeyboardKeySpec>(
  QWERTY_KEYBOARD_ROWS.flat().map((spec) => [spec.char, spec])
);

export function getKeySpecForChar(char: string): KeyboardKeySpec | null {
  return CHAR_TO_KEY_SPEC.get(char.toLowerCase()) ?? null;
}

export type KeyRowZone = "top" | "home" | "bottom" | "space" | "backspace";

export interface FingerInstruction {
  char: string;
  keyLabel: string;
  finger: FingerId;
  fingerLabel: string;
  hand: "left" | "right" | "both";
  row: KeyRowZone;
  instruction: string;
  isAnchor: boolean;
  isReach: boolean;
}

export function getFingerInstruction(
  char: string | null | undefined
): FingerInstruction | null {
  if (char === null || char === undefined || char.length === 0) {
    return null;
  }

  if (char === "Backspace" || char.toLowerCase() === "backspace") {
    const meta = FINGER_METADATA["right-pinky"];
    return {
      char: "Backspace",
      keyLabel: "Backspace",
      finger: "right-pinky",
      fingerLabel: meta.label,
      hand: "right",
      row: "backspace",
      instruction: "Use Right Pinky for Backspace",
      isAnchor: false,
      isReach: false,
    };
  }

  const normalized = char === " " ? " " : char[0].toLowerCase();
  const spec = CHAR_TO_KEY_SPEC.get(normalized);
  if (!spec) return null;

  const meta = FINGER_METADATA[spec.finger];
  const displayKey = spec.char === " " ? "Space" : spec.label;
  return {
    char: spec.char,
    keyLabel: displayKey,
    finger: spec.finger,
    fingerLabel: meta.label,
    hand: meta.hand,
    row: spec.row,
    instruction: `Use ${meta.label} Finger for ${displayKey}`.replace(
      "Either Thumb Finger",
      "Either Thumb"
    ),
    isAnchor: Boolean(spec.isAnchor),
    isReach: Boolean(spec.isReach),
  };
}

export const LESSON_MIN_ACCURACY = 80;

export interface TutorialLessonDefinition {
  id: number;
  kind: LessonKind;
  title: string;
  shortTitle: string;
  description: string;
  /** Newly focused or highlighted characters for this lesson badge */
  focusChars: readonly string[];
  /** Strict allowlist of EVERY character permitted in generated prompts */
  allowedChars: readonly string[];
  /** Base alphabetic/char pool used for procedural word generation (without optional trailing punctuation) */
  wordLetterChars: readonly string[];
  /** Default number of spaced target tokens generated per session */
  targetCount: number;
  /** Optional punctuation characters permitted in word drills when explicitly enabled */
  optionalPunctuationChars?: readonly string[];
  /** Require each generated cross-hand word to bridge two sub-sets when true */
  preferCrossHand?: boolean;
  crossHandSetA?: readonly string[];
  crossHandSetB?: readonly string[];
  minAccuracy: number;
}

const LESSON_1_CHARS = ["a", "s", "d", "f", "g"] as const;
const LESSON_3_CHARS = [";", "l", "k", "j", "h"] as const;
const LESSON_3_LETTERS = ["l", "k", "j", "h"] as const;
const LESSON_5_CHARS = ["q", "w", "e", "r", "t"] as const;
const LESSON_7_CHARS = ["p", "o", "i", "u", "y"] as const;
const LESSON_9_CHARS = [".", ",", "m", "n", "b"] as const;
const LESSON_9_LETTERS = ["m", "n", "b"] as const;
const LESSON_11_CHARS = ["z", "x", "c", "v"] as const;

export const TUTORIAL_LESSONS: readonly TutorialLessonDefinition[] = [
  {
    id: 1,
    kind: "keys",
    title: "Home Row Left + Reach",
    shortTitle: "home left",
    description:
      "Rest your left fingers on A, S, D, F and stretch your left index to G. Type 30 spaced key targets.",
    focusChars: LESSON_1_CHARS,
    allowedChars: LESSON_1_CHARS,
    wordLetterChars: LESSON_1_CHARS,
    targetCount: 30,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 2,
    kind: "words",
    title: "Lesson 1 Word Drill",
    shortTitle: "left words",
    description:
      "Lock in your left home row by typing real English words built strictly from A, S, D, F, and G.",
    focusChars: LESSON_1_CHARS,
    allowedChars: LESSON_1_CHARS,
    wordLetterChars: LESSON_1_CHARS,
    targetCount: 25,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 3,
    kind: "keys",
    title: "Home Row Right + Reach",
    shortTitle: "home right",
    description:
      "Anchor your right fingers on J, K, L, ; and reach inward to H with your right index finger.",
    focusChars: LESSON_3_CHARS,
    allowedChars: LESSON_3_CHARS,
    wordLetterChars: LESSON_3_CHARS,
    targetCount: 30,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 4,
    kind: "words",
    title: "Combined Home Rows Word Drill",
    shortTitle: "home words",
    description:
      "Coordinate both hands across A, S, D, F, G and H, J, K, L with balanced two-hand home row words.",
    focusChars: [...LESSON_1_CHARS, ...LESSON_3_CHARS],
    allowedChars: [...LESSON_1_CHARS, ...LESSON_3_CHARS],
    wordLetterChars: [...LESSON_1_CHARS, ...LESSON_3_LETTERS],
    optionalPunctuationChars: [";"],
    preferCrossHand: true,
    crossHandSetA: LESSON_1_CHARS,
    crossHandSetB: LESSON_3_LETTERS,
    targetCount: 25,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 5,
    kind: "keys",
    title: "Top Row Left",
    shortTitle: "top left",
    description:
      "Lift from home row to hit Q, W, E, R and stretch your left index up to T cleanly.",
    focusChars: LESSON_5_CHARS,
    allowedChars: LESSON_5_CHARS,
    wordLetterChars: LESSON_5_CHARS,
    targetCount: 30,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 6,
    kind: "words",
    title: "Top Row Left + Home Rows Word Drill",
    shortTitle: "top-L + home",
    description:
      "Practice fluent left top-row reaches woven through full home-row English vocabulary.",
    focusChars: [...LESSON_1_CHARS, ...LESSON_3_LETTERS, ...LESSON_5_CHARS],
    allowedChars: [...LESSON_1_CHARS, ...LESSON_3_LETTERS, ...LESSON_5_CHARS],
    wordLetterChars: [...LESSON_1_CHARS, ...LESSON_3_LETTERS, ...LESSON_5_CHARS],
    targetCount: 25,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 7,
    kind: "keys",
    title: "Top Row Right",
    shortTitle: "top right",
    description:
      "Train right-hand upward motions across Y, U, I, O, and P before returning to J, K, L, ;.",
    focusChars: LESSON_7_CHARS,
    allowedChars: LESSON_7_CHARS,
    wordLetterChars: LESSON_7_CHARS,
    targetCount: 30,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 8,
    kind: "words",
    title: "Top Row + Right Home Row Drill",
    shortTitle: "top + R-home",
    description:
      "Combine Lessons 3, 5, and 7 (L, K, J, H + Q, W, E, R, T + P, O, I, U, Y) with strict key isolation.",
    focusChars: [...LESSON_3_LETTERS, ...LESSON_5_CHARS, ...LESSON_7_CHARS],
    allowedChars: [...LESSON_3_LETTERS, ...LESSON_5_CHARS, ...LESSON_7_CHARS],
    wordLetterChars: [...LESSON_3_LETTERS, ...LESSON_5_CHARS, ...LESSON_7_CHARS],
    targetCount: 25,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 9,
    kind: "keys",
    title: "Bottom Row Right",
    shortTitle: "bottom right",
    description:
      "Drop smoothly to B (left index), N, M (right index), comma (right middle), and period (right ring).",
    focusChars: LESSON_9_CHARS,
    allowedChars: LESSON_9_CHARS,
    wordLetterChars: LESSON_9_CHARS,
    targetCount: 30,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 10,
    kind: "words",
    title: "Mixed Drill (Top + Right Home + Bottom Right)",
    shortTitle: "mixed 3·5·7·9",
    description:
      "Drill real multi-syllable words and comma/period phrasing across Lessons 3, 5, 7, and 9.",
    focusChars: [
      ...LESSON_3_LETTERS,
      ...LESSON_5_CHARS,
      ...LESSON_7_CHARS,
      ...LESSON_9_CHARS,
    ],
    allowedChars: [
      ...LESSON_3_LETTERS,
      ...LESSON_5_CHARS,
      ...LESSON_7_CHARS,
      ...LESSON_9_CHARS,
    ],
    wordLetterChars: [
      ...LESSON_3_LETTERS,
      ...LESSON_5_CHARS,
      ...LESSON_7_CHARS,
      ...LESSON_9_LETTERS,
    ],
    optionalPunctuationChars: [",", "."],
    targetCount: 25,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 11,
    kind: "keys",
    title: "Bottom Row Left",
    shortTitle: "bottom left",
    description:
      "Master the final four letters on the left bottom row: Z, X, C, and V.",
    focusChars: LESSON_11_CHARS,
    allowedChars: LESSON_11_CHARS,
    wordLetterChars: LESSON_11_CHARS,
    targetCount: 30,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
  {
    id: 12,
    kind: "words",
    title: "Master Cumulative Drill",
    shortTitle: "master a-z",
    description:
      "Put all 26 letters together across home, top, and bottom rows to graduate to full typing tests.",
    focusChars: [
      ...LESSON_1_CHARS,
      ...LESSON_3_LETTERS,
      ...LESSON_5_CHARS,
      ...LESSON_7_CHARS,
      ...LESSON_9_LETTERS,
      ...LESSON_11_CHARS,
    ],
    allowedChars: [
      ...LESSON_1_CHARS,
      ...LESSON_3_LETTERS,
      ...LESSON_5_CHARS,
      ...LESSON_7_CHARS,
      ...LESSON_9_LETTERS,
      ...LESSON_11_CHARS,
    ],
    wordLetterChars: [
      ...LESSON_1_CHARS,
      ...LESSON_3_LETTERS,
      ...LESSON_5_CHARS,
      ...LESSON_7_CHARS,
      ...LESSON_9_LETTERS,
      ...LESSON_11_CHARS,
    ],
    targetCount: 30,
    minAccuracy: LESSON_MIN_ACCURACY,
  },
];

const CURATED_TUTORIAL_WORDS: readonly string[] = [
  // Lesson 2 ({a, s, d, f, g})
  "a",
  "as",
  "ad",
  "ads",
  "add",
  "adds",
  "dad",
  "dads",
  "daff",
  "dag",
  "dags",
  "fad",
  "fads",
  "gad",
  "gads",
  "gaff",
  "gaffs",
  "gag",
  "gags",
  "gas",
  "sad",
  "sag",
  "sags",
  "sass",
  // Lesson 4 ({a, s, d, f, g, l, k, j, h})
  "all",
  "ask",
  "asks",
  "ash",
  "dash",
  "fall",
  "falls",
  "flag",
  "flags",
  "flash",
  "flask",
  "galah",
  "glad",
  "glass",
  "had",
  "hag",
  "half",
  "hall",
  "halls",
  "has",
  "hash",
  "jag",
  "jags",
  "lad",
  "lads",
  "lag",
  "lags",
  "lash",
  "salad",
  "salads",
  "shall",
  "slash",
  "alfalfa",
  // Lesson 6 (+ {q, w, e, r, t})
  "after",
  "alert",
  "are",
  "art",
  "ate",
  "dark",
  "date",
  "dead",
  "deal",
  "dear",
  "desk",
  "draft",
  "drag",
  "draw",
  "ear",
  "ears",
  "earth",
  "east",
  "eat",
  "edge",
  "else",
  "fake",
  "far",
  "fast",
  "faster",
  "fate",
  "father",
  "fear",
  "feast",
  "feather",
  "fed",
  "feed",
  "feel",
  "feet",
  "felt",
  "few",
  "fled",
  "fleet",
  "flesh",
  "free",
  "fresh",
  "gate",
  "gather",
  "gear",
  "geek",
  "get",
  "gets",
  "grate",
  "great",
  "greed",
  "green" /* filtered automatically when 'n' absent */,
  "greet",
  "hard",
  "hate",
  "head",
  "heal",
  "health",
  "hear",
  "heard",
  "heart",
  "heat",
  "held",
  "her",
  "here",
  "lake",
  "large",
  "lark",
  "late",
  "later",
  "lead",
  "leaf",
  "least",
  "leather",
  "led",
  "leek",
  "left",
  "less",
  "let",
  "letter",
  "rake",
  "rare",
  "rate",
  "rather",
  "raw",
  "read",
  "real",
  "red",
  "reed",
  "reef",
  "rest",
  "safe",
  "sake",
  "sale",
  "salt",
  "saw",
  "sea",
  "seal",
  "seat",
  "see",
  "seed",
  "seek",
  "self",
  "sell",
  "set",
  "shake",
  "share",
  "shark",
  "sharp" /* filtered where 'p' absent */,
  "shed",
  "shelf",
  "skate",
  "sled",
  "sleek",
  "slate",
  "stage",
  "stake",
  "stale",
  "star",
  "stare",
  "start",
  "state",
  "stead",
  "steal",
  "steel",
  "steer",
  "street",
  "sweat",
  "sweet",
  "take",
  "tale",
  "talk",
  "tall",
  "task",
  "taste",
  "tea",
  "tear",
  "tease",
  "tell",
  "test",
  "that",
  "the",
  "there",
  "these",
  "three",
  "trade",
  "tread",
  "treat",
  "tree",
  "trees",
  "wage",
  "wait",
  "wake",
  "walk",
  "wall",
  "war",
  "ward",
  "warm",
  "was",
  "wash",
  "waste",
  "water",
  "weak",
  "wealth",
  "wear",
  "weather",
  "wed",
  "weed",
  "week",
  "well",
  "were",
  "west",
  "wet",
  "whale",
  "what",
  "wheat",
  "wheel",
  "where",
  "yard",
  // Lesson 8 ({l, k, j, h, q, w, e, r, t, p, o, i, u, y})
  "hello",
  "help",
  "hero",
  "hey",
  "hi",
  "hill",
  "hip",
  "hit",
  "hole",
  "holy",
  "hope",
  "hot",
  "hotel",
  "hour",
  "how",
  "hue",
  "hurt",
  "ill",
  "it",
  "joke",
  "jolt",
  "joy",
  "jute",
  "keep",
  "kept",
  "kettle",
  "key",
  "kill",
  "kilt",
  "kite",
  "kitty",
  "like",
  "lily",
  "lip",
  "lit",
  "little",
  "loop",
  "loot",
  "lute",
  "lye",
  "oil",
  "oily",
  "ok",
  "or",
  "other",
  "our",
  "out",
  "outer",
  "owe",
  "owl",
  "peel",
  "peer",
  "per",
  "pet",
  "pie",
  "pier",
  "pike",
  "pile",
  "pill",
  "pilot",
  "pit",
  "pity",
  "plot",
  "plow",
  "ploy",
  "plop",
  "poet",
  "poetry",
  "poke",
  "pole",
  "poll",
  "polo",
  "pool",
  "poor",
  "pop",
  "pope",
  "pork",
  "port",
  "pot",
  "pour",
  "pout",
  "power",
  "pretty",
  "prior",
  "pro",
  "prop",
  "proper",
  "prowl",
  "pull",
  "pulp",
  "pup",
  "pupil",
  "pure",
  "purr",
  "put",
  "putter",
  "query",
  "queue",
  "quiet",
  "quill",
  "quilt",
  "quip",
  "quit",
  "quite",
  "quote",
  "reel",
  "rely",
  "reply",
  "report",
  "require",
  "retire",
  "retry",
  "riot",
  "ripe",
  "ripple",
  "rite",
  "roil",
  "role",
  "roll",
  "rook",
  "root",
  "rope",
  "rot",
  "rote",
  "route",
  "row",
  "royal",
  "rule",
  "ruler",
  "rut",
  "rye",
  "tee",
  "teeth",
  "teller",
  "their",
  "they",
  "threw",
  "thrill",
  "throw",
  "thy",
  "tie",
  "tier",
  "tile",
  "till",
  "tilt",
  "tip",
  "tire",
  "title",
  "to",
  "toe",
  "toil",
  "toll",
  "too",
  "took",
  "tool",
  "top",
  "topple",
  "tore",
  "tort",
  "tot",
  "tour",
  "tow",
  "tower",
  "toy",
  "trek",
  "trill",
  "trio",
  "trip",
  "troll",
  "troop",
  "trot",
  "true",
  "truly",
  "try",
  "tulip",
  "turtle",
  "tutor",
  "tweet",
  "twirl",
  "two",
  "type",
  "tyre",
  "upper",
  "uproot",
  "utter",
  "we",
  "wee",
  "weep",
  "welt",
  "wept",
  "while",
  "whip",
  "whir",
  "whirl",
  "white",
  "who",
  "whole",
  "whop",
  "why",
  "wiki",
  "will",
  "wilt",
  "wipe",
  "wire",
  "wiry",
  "wit",
  "witty",
  "woe",
  "wok",
  "woke",
  "wool",
  "wore",
  "work",
  "wort",
  "worth",
  "worthy",
  "wow",
  "write",
  "writer",
  "wrote",
  "yell",
  "yellow",
  "yep",
  "yet",
  "yew",
  "yolk",
  "you",
  "your",
  "youth",
  "yowl",
  "yule",
  // Lesson 10 (+ {m, n, b})
  "be",
  "been",
  "before",
  "begin",
  "below",
  "belt",
  "bend",
  "bent",
  "best",
  "better",
  "between",
  "beyond",
  "bill",
  "bin",
  "bit",
  "bite",
  "bloom",
  "blow",
  "blue",
  "blur",
  "boat",
  "boil",
  "bolt",
  "bone",
  "book",
  "boom",
  "boot",
  "born",
  "borrow",
  "both",
  "bottle",
  "bottom",
  "bow",
  "bowl",
  "boy",
  "bring",
  "broken",
  "brother",
  "brown",
  "build",
  "built",
  "bulb",
  "bump",
  "bun",
  "burn",
  "bury",
  "but",
  "butter",
  "button",
  "buy",
  "by",
  "byte",
  "element",
  "emblem",
  "empire",
  "employ",
  "empty",
  "enemy",
  "enter",
  "entry",
  "enum",
  "envy",
  "erroneous",
  "home",
  "honey",
  "humor",
  "hymn",
  "import",
  "in",
  "ink",
  "inner",
  "input",
  "into",
  "iron",
  "item",
  "join",
  "joint",
  "journey",
  "jumbo",
  "jump",
  "junior",
  "keen",
  "ken",
  "kernel",
  "kilo",
  "kin",
  "king",
  "knew",
  "knit",
  "knob",
  "knot",
  "know",
  "known",
  "lemon",
  "limit",
  "line",
  "link",
  "lion",
  "lobe",
  "loom",
  "lumen",
  "lump",
  "men",
  "menu",
  "mere",
  "merit",
  "meter",
  "mile",
  "milk",
  "mill",
  "mine",
  "minor",
  "mint",
  "minute",
  "mirror",
  "mitten",
  "mobile",
  "modern",
  "moment",
  "money",
  "monitor",
  "monkey",
  "month",
  "moon",
  "more",
  "morning",
  "motion",
  "motive",
  "motor",
  "mount",
  "mourn",
  "mouth",
  "muffin",
  "mumble",
  "mummy",
  "my",
  "myth",
  "near",
  "neither",
  "neon",
  "nerve",
  "net",
  "network",
  "new",
  "next",
  "nib",
  "nine",
  "no",
  "noble",
  "nod",
  "none",
  "noon",
  "nor",
  "norm",
  "north",
  "not",
  "note",
  "noun",
  "novel",
  "now",
  "null",
  "numb",
  "number",
  "nut",
  "obey",
  "omit",
  "on",
  "one",
  "only",
  "onto",
  "open",
  "opinion",
  "orbit",
  "origin",
  "ornament",
  "ourself",
  "output",
  "own",
  "owner",
  "pen",
  "penny",
  "people",
  "pepper",
  "percent",
  "permit",
  "phone",
  "photo",
  "pi",
  "pin",
  "pine",
  "pink",
  "pint",
  "pioneer",
  "plum",
  "plumb",
  "plume",
  "plump",
  "poem",
  "point",
  "pointer",
  "poison",
  "polite",
  "pony",
  "popcorn",
  "portent",
  "portion",
  "potion",
  "pottery",
  "print",
  "printer",
  "problem",
  "project",
  "prompt",
  "prone",
  "pronoun",
  "protein",
  "prune",
  "pump",
  "pumpkin",
  "pun",
  "pupil",
  "puppet",
  "pylon",
  "python",
  "queen",
  "quorum",
  "ribbon",
  "rim",
  "rinse",
  "robin",
  "robot",
  "room",
  "ruby",
  "ruin",
  "rumble",
  "rumor",
  "run",
  "runner",
  "runtime",
  "ten",
  "tend",
  "tenor",
  "tent",
  "term",
  "theme",
  "then",
  "thin",
  "think",
  "thorn",
  "though",
  "thrown",
  "thumb",
  "timber",
  "time",
  "timer",
  "tin",
  "tiny",
  "token",
  "tomorrow",
  "ton",
  "tone",
  "tongue",
  "tonight",
  "tumble",
  "tune",
  "tunnel",
  "turnip",
  "twin",
  "umber",
  "union",
  "unit",
  "unite",
  "until",
  "upon",
  "urn",
  "venom",
  "verb",
  "weber",
  "web",
  "welcome",
  "when",
  "whom",
  "win",
  "wind",
  "window",
  "wine",
  "wing",
  "winner",
  "winter",
  "woman",
  "women",
  "won",
  "wonder",
  "worn",
  "worry",
  "woven",
  "wren",
  "written",
  "yon",
  // Lesson 12 extras showcasing z, x, c, v
  "above",
  "access",
  "active",
  "advance",
  "advice",
  "amazing",
  "analyze",
  "archive",
  "avenue",
  "balance",
  "because",
  "become",
  "breeze",
  "bronze",
  "canvas",
  "center",
  "chance",
  "change",
  "check",
  "choice",
  "circle",
  "citizen",
  "civic",
  "clean",
  "clear",
  "clever",
  "clock",
  "close",
  "cloud",
  "code",
  "coffee",
  "collect",
  "column",
  "combine",
  "common",
  "complex",
  "concept",
  "connect",
  "context",
  "control",
  "convert",
  "convex",
  "cover",
  "craft",
  "create",
  "crisp",
  "curve",
  "custom",
  "cycle",
  "decide",
  "device",
  "direct",
  "discover",
  "divide",
  "driven",
  "dynamic",
  "exact",
  "example",
  "exceed",
  "except",
  "excite",
  "execute",
  "expect",
  "explain",
  "explore",
  "express",
  "extend",
  "extra",
  "fabric",
  "factor",
  "fix",
  "fixed",
  "flex",
  "focus",
  "force",
  "freeze",
  "galaxy",
  "gaze",
  "glaze",
  "grace",
  "haven",
  "horizon",
  "index",
  "inject",
  "invest",
  "jazz",
  "journey",
  "kernel",
  "keyboard",
  "level",
  "lexical",
  "logic",
  "luxury",
  "matrix",
  "maximum",
  "maze",
  "mix",
  "mixed",
  "move",
  "music",
  "next",
  "nice",
  "novel",
  "object",
  "observe",
  "office",
  "oxygen",
  "ozone",
  "pace",
  "pack",
  "pixel",
  "pizza",
  "place",
  "practice",
  "precise",
  "prefix",
  "prevent",
  "price",
  "privacy",
  "process",
  "produce",
  "project",
  "protect",
  "provide",
  "public",
  "puzzle",
  "quench",
  "quick",
  "quiet",
  "quiz",
  "reach",
  "react",
  "receive",
  "recent",
  "record",
  "relax",
  "resolve",
  "review",
  "rhythm",
  "river",
  "rocket",
  "save",
  "scale",
  "scan",
  "scene",
  "school",
  "science",
  "score",
  "screen",
  "script",
  "search",
  "second",
  "section",
  "secure",
  "select",
  "sequence",
  "server",
  "service",
  "seven",
  "silver",
  "simple",
  "since",
  "six",
  "size",
  "skill",
  "slice",
  "smooth",
  "solve",
  "source",
  "space",
  "special",
  "stack",
  "static",
  "strict",
  "string",
  "structure",
  "subject",
  "success",
  "surface",
  "switch",
  "syntax",
  "system",
  "texture",
  "toxic",
  "trace",
  "track",
  "travel",
  "value",
  "vector",
  "verify",
  "version",
  "very",
  "victor",
  "view",
  "vision",
  "visual",
  "vital",
  "vivid",
  "voice",
  "volume",
  "vortex",
  "vowel",
  "wave",
  "wax",
  "zero",
  "zigzag",
  "zip",
  "zone",
  "zoom",
  ...TOP_200_WORDS,
];

const UNIQUE_CURATED_WORDS: readonly string[] = Array.from(
  new Set(CURATED_TUTORIAL_WORDS.map((w) => w.trim().toLowerCase()))
).filter((w) => w.length > 0 && !w.includes(" "));

export function getTutorialLesson(lessonId: number): TutorialLessonDefinition {
  return (
    TUTORIAL_LESSONS.find((lesson) => lesson.id === lessonId) ??
    TUTORIAL_LESSONS[0]
  );
}

export interface GenerateLessonOptions {
  /** Overrides default target count (Note: Lesson 1 always generates 30 items unless explicitly overridden) */
  count?: number;
  /** Optional semicolon trailing punctuation in Lesson 4 word drills (default false) */
  includeSemicolon?: boolean;
  /** Optional comma/period phrasing in Lesson 10 mixed drills (default true) */
  includePunctuation?: boolean;
  /** Deterministic RNG for unit tests */
  rng?: () => number;
}

export function getAllowedCharsForLesson(
  lessonId: number,
  options: Pick<
    GenerateLessonOptions,
    "includeSemicolon" | "includePunctuation"
  > = {}
): string[] {
  const lesson = getTutorialLesson(lessonId);
  if (lesson.kind === "keys") {
    return [...lesson.allowedChars];
  }

  if (lesson.id === 4) {
    return options.includeSemicolon
      ? [...lesson.allowedChars]
      : [...lesson.wordLetterChars];
  }

  if (lesson.id === 10) {
    return options.includePunctuation === false
      ? [...lesson.wordLetterChars]
      : [...lesson.allowedChars];
  }

  return [...lesson.wordLetterChars];
}

/**
 * Strict character invariant verifier: returns true ONLY when every character in `token`
 * belongs to the lesson's allowed character set (and non-empty).
 */
export function isTokenAllowedForLesson(
  token: string,
  lessonId: number,
  options: Pick<
    GenerateLessonOptions,
    "includeSemicolon" | "includePunctuation"
  > = {}
): boolean {
  if (!token || token.length === 0) return false;
  const lesson = getTutorialLesson(lessonId);
  const strictCeiling = new Set(lesson.allowedChars);
  const activePool = new Set(getAllowedCharsForLesson(lessonId, options));

  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (!strictCeiling.has(ch) || !activePool.has(ch)) {
      return false;
    }
    // Semicolons in Lesson 4 word drills (when enabled) belong strictly at word end
    if (lesson.id === 4 && ch === ";" && i !== token.length - 1) {
      return false;
    }
    // Commas/periods in Lesson 10 belong strictly at word end
    if (
      lesson.id === 10 &&
      (ch === "," || ch === ".") &&
      (i !== token.length - 1 || token.length < 2)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Validates an entire generated token stream and filters out any out-of-curriculum token.
 * Throws if an unrecoverable leak were ever constructed.
 */
export function assertValidLessonTokens(
  lessonId: number,
  tokens: readonly string[],
  options: Pick<
    GenerateLessonOptions,
    "includeSemicolon" | "includePunctuation"
  > = {}
): string[] {
  for (const token of tokens) {
    if (!isTokenAllowedForLesson(token, lessonId, options)) {
      throw new Error(
        `Lesson ${lessonId} generated out-of-curriculum token: "${token}"`
      );
    }
  }
  return [...tokens];
}

function generateProceduralWord(
  allowedLetters: readonly string[],
  rng: () => number,
  minLen = 2,
  maxLen = 4
): string {
  const vowels = allowedLetters.filter((ch) =>
    ["a", "e", "i", "o", "u", "y"].includes(ch)
  );
  const consonants = allowedLetters.filter((ch) => !vowels.includes(ch));
  const length = minLen + Math.floor(rng() * (maxLen - minLen + 1));

  let word = "";
  for (let i = 0; i < length; i++) {
    const useVowel =
      vowels.length > 0 &&
      (consonants.length === 0 || (i % 2 === 1 && rng() < 0.78));
    const pool = useVowel ? vowels : consonants.length > 0 ? consonants : allowedLetters;
    word += pool[Math.floor(rng() * pool.length)];
  }

  return word;
}

function buildKeyIntroSequence(
  lesson: TutorialLessonDefinition,
  targetCount: number,
  rng: () => number
): string[] {
  const chars = [...lesson.allowedChars];
  // Lesson 1 generates strictly 30 single-character spaced drills so both item count and
  // character count equal 30 and every item strictly uses {a, s, d, f, g}.
  if (lesson.id === 1) {
    // Progressive home-row left anchor -> outward -> reach 'g' -> randomized balanced practice
    const introSequence = [
      "f",
      "f",
      "d",
      "d",
      "s",
      "s",
      "a",
      "a",
      "f",
      "g",
      "g",
      "f",
      "d",
      "s",
      "a",
    ];
    const items: string[] = [];
    for (let i = 0; i < targetCount; i++) {
      if (i < introSequence.length) {
        items.push(introSequence[i]);
      } else {
        let pick = chars[Math.floor(rng() * chars.length)];
        if (chars.length > 1 && i >= introSequence.length && pick === items[i - 1] && rng() < 0.65) {
          const alt = chars.filter((c) => c !== items[i - 1]);
          pick = alt[Math.floor(rng() * alt.length)];
        }
        items.push(pick);
      }
    }
    return items.slice(0, targetCount);
  }

  // Remaining key-intro lessons (3, 5, 7, 9, 11): 15 guided single-key strikes followed
  // by 15 smooth 2-key finger transitions strictly from that lesson's character set.
  const ordered = [...chars].reverse(); // Index anchor first (j/t/y/b/v or balanced order)
  const items: string[] = [];

  for (let i = 0; i < targetCount; i++) {
    if (i < ordered.length * 2) {
      items.push(ordered[Math.floor(i / 2) % ordered.length]);
    } else if (i < ordered.length * 3) {
      items.push(chars[Math.floor(rng() * chars.length)]);
    } else {
      const a = chars[Math.floor(rng() * chars.length)];
      let b = chars[Math.floor(rng() * chars.length)];
      if (chars.length > 1 && b === a && rng() < 0.6) {
        const others = chars.filter((c) => c !== a);
        b = others[Math.floor(rng() * others.length)];
      }
      items.push(rng() < 0.45 ? a : `${a}${b}`);
    }
  }

  return items.slice(0, targetCount);
}

/**
 * Generates strictly validated practice targets/words for a beginner tutorial lesson (1..12).
 * Every returned token is checked against the strict lesson character allowlist so no
 * unlearned key can ever leak into a lesson.
 */
export function generateLessonContent(
  lessonId: number,
  options: GenerateLessonOptions = {}
): string[] {
  const lesson = getTutorialLesson(lessonId);
  const rng = options.rng ?? Math.random;
  const targetCount = Math.max(
    1,
    Math.floor(options.count ?? lesson.targetCount)
  );

  if (lesson.kind === "keys") {
    const sequence = buildKeyIntroSequence(lesson, targetCount, rng);
    return assertValidLessonTokens(lesson.id, sequence, options);
  }

  const baseLetterSet = new Set(lesson.wordLetterChars);
  const curatedPool = UNIQUE_CURATED_WORDS.filter((word) => {
    for (const ch of word) {
      if (!baseLetterSet.has(ch)) return false;
    }
    return true;
  });

  // For Lesson 4, strongly favor words spanning BOTH hands (Lesson 1 + Lesson 3)
  let preferredPool = curatedPool;
  if (lesson.preferCrossHand && lesson.crossHandSetA && lesson.crossHandSetB) {
    const setA = new Set(lesson.crossHandSetA);
    const setB = new Set(lesson.crossHandSetB);
    const crossHandWords = curatedPool.filter(
      (word) =>
        word.split("").some((ch) => setA.has(ch)) &&
        word.split("").some((ch) => setB.has(ch))
    );
    if (crossHandWords.length >= 6) {
      preferredPool = crossHandWords;
    }
  }

  // For Lesson 12, ensure bottom-left characters (z, x, c, v) appear regularly in generated drills
  const specialLesson12Words =
    lesson.id === 12
      ? curatedPool.filter((word) => /[zxcv]/.test(word))
      : [];

  const result: string[] = [];
  let previousBase = "";

  for (let i = 0; i < targetCount; i++) {
    let baseWord = "";

    // Guarantee procedural mixing in Lesson 2 alongside curated fallback words
    const useProceduralFallback =
      preferredPool.length === 0 || (lesson.id === 2 && i % 4 === 3);

    if (!useProceduralFallback) {
      const sourcePool =
        lesson.id === 12 && specialLesson12Words.length > 0 && i % 2 === 1
          ? specialLesson12Words
          : preferredPool;

      let candidate = sourcePool[Math.floor(rng() * sourcePool.length)];
      if (sourcePool.length > 1 && candidate === previousBase) {
        const filtered = sourcePool.filter((w) => w !== previousBase);
        candidate = filtered[Math.floor(rng() * filtered.length)];
      }
      baseWord = candidate;
    } else {
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = generateProceduralWord(
          lesson.wordLetterChars,
          rng,
          lesson.id === 2 ? 2 : 3,
          lesson.id === 2 ? 4 : 5
        );
        if (candidate !== previousBase) {
          baseWord = candidate;
          break;
        }
      }
      if (!baseWord) {
        baseWord = generateProceduralWord(lesson.wordLetterChars, rng, 2, 3);
      }
    }

    previousBase = baseWord;
    let formattedToken = baseWord;

    // Lesson 4 optional semicolon ending when explicitly enabled
    if (lesson.id === 4 && options.includeSemicolon && (i + 1) % 5 === 0) {
      formattedToken = `${baseWord};`;
    }

    // Lesson 10 comma/period phrasing when punctuation option is active (default true)
    if (
      lesson.id === 10 &&
      options.includePunctuation !== false &&
      baseWord.length >= 2
    ) {
      if ((i + 1) % 7 === 0) {
        formattedToken = `${baseWord}.`;
      } else if ((i + 1) % 4 === 0) {
        formattedToken = `${baseWord},`;
      }
    }

    // Final per-token invariant guard before pushing
    if (!isTokenAllowedForLesson(formattedToken, lesson.id, options)) {
      const fallbackChar = lesson.wordLetterChars[0] ?? "a";
      formattedToken = fallbackChar;
    }

    result.push(formattedToken);
  }

  return assertValidLessonTokens(lesson.id, result, options);
}
