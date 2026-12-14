import type { KeystrokeTimingSummary } from "./anti-cheat.ts";
import type {
  CharacterBreakdown,
  TelemetrySnapshot,
  TestConfig,
} from "./typing-engine.ts";

export type WordLanguage =
  | "english_200"
  | "english_1k"
  | "python"
  | "javascript"
  | "sql";

export interface WordLanguageOption {
  id: WordLanguage;
  label: string;
  shortLabel: string;
  group: "english" | "code";
  description: string;
}

export const WORD_LANGUAGE_OPTIONS: readonly WordLanguageOption[] = [
  {
    id: "english_200",
    label: "english 200",
    shortLabel: "eng 200",
    group: "english",
    description: "Top 200 most common English words",
  },
  {
    id: "english_1k",
    label: "english 1k",
    shortLabel: "eng 1k",
    group: "english",
    description: "Expanded 1,000-word everyday vocabulary",
  },
  {
    id: "python",
    label: "python",
    shortLabel: "python",
    group: "code",
    description: "Python keywords, built-ins, and idioms",
  },
  {
    id: "javascript",
    label: "javascript",
    shortLabel: "js / ts",
    group: "code",
    description: "JS/TS syntax, async, array, and DOM tokens",
  },
  {
    id: "sql",
    label: "sql",
    shortLabel: "sql",
    group: "code",
    description: "PostgreSQL queries, joins, and aggregates",
  },
];

export const VALID_WORD_LANGUAGES: ReadonlySet<string> = new Set(
  WORD_LANGUAGE_OPTIONS.map((o) => o.id)
);

export function isValidWordLanguage(value: unknown): value is WordLanguage {
  return typeof value === "string" && VALID_WORD_LANGUAGES.has(value);
}

export function formatWordLanguageDisplay(languageLabel: string): string {
  const [base, ...mods] = languageLabel.split("+");
  const baseLabel =
    WORD_LANGUAGE_OPTIONS.find((o) => o.id === base)?.label ??
    base.replace(/_/g, " ");
  if (mods.length === 0) return baseLabel;
  return `${baseLabel} + ${mods.join(" + ")}`;
}

export type QuoteLengthTier = "short" | "medium" | "long";
export type QuoteLengthFilter = "all" | QuoteLengthTier;
export type QuoteTopic = "programming" | "literature";
export type QuoteTopicFilter = "all" | QuoteTopic;

export const QUOTE_LENGTH_OPTIONS: readonly QuoteLengthFilter[] = [
  "all",
  "short",
  "medium",
  "long",
];

export const QUOTE_TOPIC_OPTIONS: readonly QuoteTopicFilter[] = [
  "all",
  "programming",
  "literature",
];

export type PersistedMode = "time" | "words" | "quote" | "custom";

export interface SaveResultPayload {
  testToken: string;
  wordStreamHash: string;
  mode: PersistedMode;
  modeValue: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  completedWords: number;
  correctSpaces: number;
  correctKeystrokes: number;
  telemetry: TelemetrySnapshot[];
  charStats: CharacterBreakdown;
  timingSummary: KeystrokeTimingSummary;
}

export interface PersonalBestGridSlot {
  key: "15s" | "30s" | "60s" | "10w" | "25w" | "50w";
  label: string;
  mode: "time" | "words";
  modeValue: "15" | "30" | "60" | "10" | "25" | "50";
  bestWpm: number | null;
  accuracy: number | null;
  consistency: number | null;
  updatedAt: string | null;
}

export interface ProfileHistoryItem {
  id: string;
  mode: string;
  modeValue: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  charStats: CharacterBreakdown;
  createdAt: string;
}

export interface ProfileProgressionPoint {
  index: number;
  dateLabel: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  modeLabel: string;
}

export interface ProfileDashboardData {
  user: {
    id: string;
    username: string;
    email: string | null;
    avatarUrl: string | null;
    createdAt: string;
  };
  stats: {
    totalTests: number;
    averageWpm: number;
    averageRawWpm: number;
    averageAccuracy: number;
    averageConsistency: number;
    bestOverallWpm: number;
  };
  personalBestsGrid: PersonalBestGridSlot[];
  historyProgression: ProfileProgressionPoint[];
  recentHistory: {
    items: ProfileHistoryItem[];
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
}

export function getModeValueForConfig(config: TestConfig): string {
  if (config.mode === "time") return String(config.timeSeconds);
  if (config.mode === "words") return String(config.wordCount);
  if (config.mode === "quote") return config.quoteLength;
  return "custom";
}

export function getLanguageLabelForConfig(config: TestConfig): string {
  if (config.mode === "quote") return "quote";
  if (config.mode === "custom") return "custom";
  const baseLanguage: WordLanguage = isValidWordLanguage(config.language)
    ? config.language
    : "english_200";
  const parts: string[] = [baseLanguage];
  if (config.punctuation) parts.push("punct");
  if (config.numbers) parts.push("num");
  return parts.join("+");
}
