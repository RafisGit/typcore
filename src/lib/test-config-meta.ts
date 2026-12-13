import type { KeystrokeTimingSummary } from "./anti-cheat.ts";
import type {
  CharacterBreakdown,
  TelemetrySnapshot,
  TestConfig,
} from "./typing-engine.ts";

export type QuoteLengthTier = "short" | "medium" | "long";
export type QuoteLengthFilter = "all" | QuoteLengthTier;

export const QUOTE_LENGTH_OPTIONS: readonly QuoteLengthFilter[] = [
  "all",
  "short",
  "medium",
  "long",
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
  const parts = ["english_200"];
  if (config.punctuation) parts.push("punct");
  if (config.numbers) parts.push("num");
  return parts.join("+");
}
