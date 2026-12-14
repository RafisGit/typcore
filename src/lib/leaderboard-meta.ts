import {
  WORD_LANGUAGE_OPTIONS,
  formatWordLanguageDisplay,
  type WordLanguage,
} from "./test-config-meta.ts";

export type LeaderboardTab = "all-time-15s" | "all-time-60s" | "daily-top-50";
export type LeaderboardLanguageFilter = "all" | WordLanguage;

export const LEADERBOARD_TABS: ReadonlyArray<{
  id: LeaderboardTab;
  label: string;
  description: string;
}> = [
  {
    id: "all-time-15s",
    label: "All-Time 15s",
    description: "Highest verified 15-second personal bests",
  },
  {
    id: "all-time-60s",
    label: "All-Time 60s",
    description: "Highest verified 60-second endurance personal bests",
  },
  {
    id: "daily-top-50",
    label: "Daily Top 50",
    description: "Fastest tests recorded today (UTC)",
  },
];

export const LEADERBOARD_LANGUAGE_FILTERS: ReadonlyArray<{
  id: LeaderboardLanguageFilter;
  label: string;
}> = [
  { id: "all", label: "all sets" },
  ...WORD_LANGUAGE_OPTIONS.map((o) => ({
    id: o.id as LeaderboardLanguageFilter,
    label: o.label,
  })),
];

export function formatLeaderboardLanguage(language: string | undefined): string {
  if (!language) return "english 200";
  return formatWordLanguageDisplay(language);
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string | null;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  mode: string;
  modeValue: string;
  language?: string;
  recordedAt: string;
  isCurrentUser: boolean;
}

export interface LeaderboardUserRankSummary {
  rank: number | null;
  wpm: number | null;
  accuracy: number | null;
  inTop50: boolean;
}

export interface LeaderboardPayload {
  tab: LeaderboardTab;
  languageFilter?: LeaderboardLanguageFilter;
  entries: LeaderboardEntry[];
  currentUserRank: LeaderboardUserRankSummary | null;
  cacheSource: "redis" | "memory" | "db";
  generatedAt: string;
}
