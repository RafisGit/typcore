import {
  ENGLISH_1K_WORDS,
  JAVASCRIPT_WORDS,
  PYTHON_WORDS,
  SQL_WORDS,
  TOP_200_WORDS,
} from "./word-lists.ts";
import { isValidWordLanguage, type WordLanguage } from "./test-config-meta.ts";

export {
  ENGLISH_1K_WORDS,
  JAVASCRIPT_WORDS,
  PYTHON_WORDS,
  SQL_WORDS,
  TOP_200_WORDS,
};

export const WORD_LIST_BY_LANGUAGE: Record<WordLanguage, readonly string[]> = {
  english_200: TOP_200_WORDS,
  english_1k: ENGLISH_1K_WORDS,
  python: PYTHON_WORDS,
  javascript: JAVASCRIPT_WORDS,
  sql: SQL_WORDS,
};

export interface GenerateWordsOptions {
  /** Optional deterministic RNG returning [0, 1) for reproducible tests. */
  random?: () => number;
  /** Optional word to avoid repeating as the very first generated item. */
  previousWord?: string;
  /** Word or programming language pool to draw from (defaults to english_200). */
  language?: WordLanguage;
  /** Inject capitalization/prose punctuation (English) or code delimiters (code sets). */
  punctuation?: boolean;
  /** Inject random numeric tokens into the word stream. */
  numbers?: boolean;
}

const SENTENCE_END_RE = /[.?!]$/;
const CODE_PUNCT_END_RE = /[.,:;!?()[\]{}<>=+\-*/]$/;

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
 * Generates randomized tokens from the selected English vocabulary or programming
 * language pool, optionally injecting numbers and punctuation without consecutive duplicates.
 */
export function generateWords(
  count: number,
  options: GenerateWordsOptions = {}
): string[] {
  if (count <= 0) return [];

  const rand = options.random ?? Math.random;
  const language: WordLanguage = isValidWordLanguage(options.language)
    ? options.language
    : "english_200";
  const pool = WORD_LIST_BY_LANGUAGE[language];
  const isCodeMode =
    language === "python" || language === "javascript" || language === "sql";
  const usePunctuation = Boolean(options.punctuation);
  const useNumbers = Boolean(options.numbers);

  const result: string[] = [];
  let prev = options.previousWord ?? "";
  let sentenceStart =
    !options.previousWord || SENTENCE_END_RE.test(options.previousWord);

  for (let i = 0; i < count; i++) {
    let token: string;
    let isNumeric = false;

    if (
      useNumbers &&
      (isCodeMode || !usePunctuation || !sentenceStart) &&
      rand() < 0.16
    ) {
      token = generateRandomNumber(rand);
      if (token === prev) {
        token = String(Number(token) + 1);
      }
      isNumeric = true;
    } else {
      let candidate = pool[Math.floor(rand() * pool.length)];
      const prevNorm = isCodeMode
        ? prev
        : prev.replace(/[^a-z0-9]/gi, "").toLowerCase();
      const candNorm = isCodeMode ? candidate : candidate.toLowerCase();

      if (pool.length > 1 && candNorm === prevNorm) {
        const offset = 1 + Math.floor(rand() * (pool.length - 1));
        const idx = (pool.indexOf(candidate) + offset) % pool.length;
        candidate = pool[idx];
      }
      token = candidate;
    }

    if (usePunctuation) {
      if (isCodeMode) {
        if (!CODE_PUNCT_END_RE.test(token)) {
          const roll = rand();
          if (!isNumeric && roll < 0.08 && !token.includes("(")) {
            token = `(${token})`;
          } else if (roll < 0.2) {
            token = `${token},`;
          } else if (roll < 0.3 && language !== "python") {
            token = `${token};`;
          } else if (roll < 0.3 && language === "python") {
            token = `${token}:`;
          }
        }
      } else if (sentenceStart && !isNumeric) {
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
