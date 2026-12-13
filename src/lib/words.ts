export const TOP_200_WORDS = [
  "the",
  "be",
  "of",
  "and",
  "a",
  "to",
  "in",
  "he",
  "have",
  "it",
  "that",
  "for",
  "they",
  "with",
  "as",
  "not",
  "on",
  "she",
  "at",
  "by",
  "this",
  "we",
  "you",
  "do",
  "but",
  "from",
  "or",
  "which",
  "one",
  "would",
  "all",
  "will",
  "there",
  "say",
  "who",
  "make",
  "when",
  "can",
  "more",
  "if",
  "no",
  "man",
  "out",
  "other",
  "so",
  "what",
  "time",
  "up",
  "go",
  "about",
  "than",
  "into",
  "could",
  "state",
  "only",
  "new",
  "year",
  "some",
  "take",
  "come",
  "these",
  "know",
  "see",
  "use",
  "get",
  "like",
  "then",
  "first",
  "any",
  "work",
  "now",
  "may",
  "such",
  "give",
  "over",
  "think",
  "most",
  "even",
  "find",
  "day",
  "also",
  "after",
  "way",
  "many",
  "must",
  "look",
  "before",
  "great",
  "back",
  "through",
  "long",
  "where",
  "much",
  "should",
  "well",
  "people",
  "down",
  "own",
  "just",
  "because",
  "good",
  "each",
  "those",
  "feel",
  "seem",
  "how",
  "high",
  "too",
  "place",
  "little",
  "world",
  "very",
  "still",
  "nation",
  "hand",
  "old",
  "life",
  "tell",
  "write",
  "become",
  "here",
  "show",
  "house",
  "both",
  "between",
  "need",
  "mean",
  "call",
  "develop",
  "under",
  "last",
  "right",
  "move",
  "thing",
  "general",
  "school",
  "never",
  "same",
  "another",
  "begin",
  "while",
  "number",
  "part",
  "turn",
  "real",
  "leave",
  "might",
  "want",
  "point",
  "form",
  "off",
  "child",
  "few",
  "small",
  "since",
  "against",
  "ask",
  "late",
  "home",
  "interest",
  "large",
  "person",
  "end",
  "open",
  "public",
  "follow",
  "during",
  "present",
  "without",
  "again",
  "hold",
  "govern",
  "around",
  "possible",
  "head",
  "consider",
  "word",
  "program",
  "problem",
  "however",
  "lead",
  "system",
  "set",
  "order",
  "eye",
  "plan",
  "run",
  "keep",
  "face",
  "fact",
  "group",
  "play",
  "stand",
  "increase",
  "early",
  "course",
  "change",
  "help",
  "line",
  "city",
] as const;

export interface GenerateWordsOptions {
  /** Optional deterministic RNG returning [0, 1) for reproducible tests. */
  random?: () => number;
  /** Optional word to avoid repeating as the very first generated item. */
  previousWord?: string;
  /** Inject capitalization, commas, periods, and quotes. */
  punctuation?: boolean;
  /** Inject random numeric tokens into the word stream. */
  numbers?: boolean;
}

const SENTENCE_END_RE = /[.?!]$/;

function generateRandomNumber(rand: () => number): string {
  const bucket = rand();
  if (bucket < 0.3) return String(Math.floor(rand() * 10));
  if (bucket < 0.65) return String(10 + Math.floor(rand() * 90));
  if (bucket < 0.85) return String(100 + Math.floor(rand() * 900));
  return String(1970 + Math.floor(rand() * 57));
}

function capitalizeWord(word: string): string {
  if (!word) return word;
  return word[0].toUpperCase() + word.slice(1);
}

/**
 * Generates a randomized array of English words from the top-200 list,
 * optionally injecting numbers and punctuation while avoiding consecutive duplicates.
 */
export function generateWords(
  count: number,
  options: GenerateWordsOptions = {}
): string[] {
  if (count <= 0) return [];

  const rand = options.random ?? Math.random;
  const usePunctuation = Boolean(options.punctuation);
  const useNumbers = Boolean(options.numbers);

  const result: string[] = [];
  let prev = options.previousWord ?? "";
  let sentenceStart =
    !options.previousWord || SENTENCE_END_RE.test(options.previousWord);

  for (let i = 0; i < count; i++) {
    let token: string;
    let isNumeric = false;

    if (useNumbers && (!usePunctuation || !sentenceStart) && rand() < 0.16) {
      token = generateRandomNumber(rand);
      if (token === prev) {
        token = String(Number(token) + 1);
      }
      isNumeric = true;
    } else {
      let candidate = TOP_200_WORDS[Math.floor(rand() * TOP_200_WORDS.length)];
      if (TOP_200_WORDS.length > 1 && candidate.toLowerCase() === prev.replace(/[^a-z0-9]/gi, "").toLowerCase()) {
        const offset = 1 + Math.floor(rand() * (TOP_200_WORDS.length - 1));
        const idx =
          (TOP_200_WORDS.indexOf(candidate) + offset) % TOP_200_WORDS.length;
        candidate = TOP_200_WORDS[idx];
      }
      token = candidate;
    }

    if (usePunctuation) {
      if (sentenceStart && !isNumeric) {
        token = capitalizeWord(token);
        sentenceStart = false;
      } else {
        const roll = rand();
        if (!isNumeric && roll < 0.08) {
          token = rand() < 0.65 ? `"${token}"` : `'${token}'`;
        } else if (roll < 0.21) {
          token = `${token},`;
        } else if (roll < 0.31) {
          const endRoll = rand();
          const mark = endRoll < 0.72 ? "." : endRoll < 0.88 ? "?" : "!";
          token = `${token}${mark}`;
          sentenceStart = true;
        } else if (!isNumeric && roll < 0.34) {
          token = `${token}${rand() < 0.5 ? ";" : ":"}`;
        }
      }
    }

    result.push(token);
    prev = token;
  }

  return result;
}

/**
 * Normalizes typographic punctuation/spaces pasted from docs or articles and splits
 * prose or code snippets into non-empty typeable word tokens.
 */
export function parseCustomText(raw: string): string[] {
  const normalized = raw
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...");

  return normalized.trim().split(/\s+/).filter(Boolean);
}
