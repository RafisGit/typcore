import type { TestResult } from "./typing-engine.ts";

export type ThemeId =
  | "monkeytype"
  | "evergreen"
  | "amber"
  | "nebula"
  | "abyss"
  | "royal-gold"
  | "supernova";

export type ThemeCategory = "free" | "milestone";

export interface ThemeColors {
  bgMain: string;
  bgCard: string;
  bgCardAlt: string;
  accent: string;
  secondary: string;
  caret: string;
  textTyped: string;
  textActive: string;
  textUntyped: string;
  error: string;
  errorExtra: string;
  border: string;
  glowAccent: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  category: ThemeCategory;
  requiredWpm: number;
  tierLabel?: string;
  colors: ThemeColors;
}

export const THEME_STORAGE_KEY = "typcore-theme";
export const BEST_WPM_STORAGE_KEY = "typcore-best-wpm";
export const SEEN_UNLOCKS_STORAGE_KEY = "typcore-seen-theme-unlocks";
export const DEFAULT_THEME_ID: ThemeId = "monkeytype";

export const THEMES: readonly ThemeDefinition[] = [
  {
    id: "monkeytype",
    name: "Monkeytype",
    subtitle: "Classic Dark",
    category: "free",
    requiredWpm: 0,
    colors: {
      bgMain: "#1e1e24",
      bgCard: "#1a1a1f",
      bgCardAlt: "#2c2b30",
      accent: "#e2b714",
      secondary: "#e2b714",
      caret: "#e2b714",
      textTyped: "#d1d0c5",
      textActive: "#d1d0c5",
      textUntyped: "#646669",
      error: "#ca4754",
      errorExtra: "#8f2f39",
      border: "#2c2b30",
      glowAccent: "none",
    },
  },
  {
    id: "evergreen",
    name: "Nordic Evergreen",
    subtitle: "Deep Forest",
    category: "free",
    requiredWpm: 0,
    colors: {
      bgMain: "#121B16",
      bgCard: "#17241E",
      bgCardAlt: "#1C2E25",
      accent: "#2DD4BF",
      secondary: "#E29578",
      caret: "#2DD4BF",
      textTyped: "#4ADE80",
      textActive: "#F0EAD6",
      textUntyped: "#52796F",
      error: "#EF4444",
      errorExtra: "#991B1B",
      border: "#1C2E25",
      glowAccent: "none",
    },
  },
  {
    id: "amber",
    name: "Retro Amber",
    subtitle: "Copper Terminal",
    category: "free",
    requiredWpm: 0,
    colors: {
      bgMain: "#16120E",
      bgCard: "#1E1712",
      bgCardAlt: "#261E17",
      accent: "#F59E0B",
      secondary: "#EA580C",
      caret: "#F59E0B",
      textTyped: "#EA580C",
      textActive: "#FDE68A",
      textUntyped: "#6B5542",
      error: "#DC2626",
      errorExtra: "#991B1B",
      border: "#261E17",
      glowAccent: "none",
    },
  },
  {
    id: "nebula",
    name: "Amethyst Nebula",
    subtitle: "40+ WPM Reward",
    category: "milestone",
    requiredWpm: 40,
    tierLabel: "40 WPM",
    colors: {
      bgMain: "#0B051D",
      bgCard: "#12092B",
      bgCardAlt: "#1F0D3D",
      accent: "#D946EF",
      secondary: "#06B6D4",
      caret: "#06B6D4",
      textTyped: "#A855F7",
      textActive: "#FDF4FF",
      textUntyped: "#4A3E68",
      error: "#FF4499",
      errorExtra: "#BE185D",
      border: "#1F0D3D",
      glowAccent: "0 0 12px rgba(217, 70, 239, 0.4)",
    },
  },
  {
    id: "abyss",
    name: "Bioluminescent Abyss",
    subtitle: "60+ WPM Reward",
    category: "milestone",
    requiredWpm: 60,
    tierLabel: "60 WPM",
    colors: {
      bgMain: "#030F14",
      bgCard: "#061922",
      bgCardAlt: "#091F28",
      accent: "#00FFFF",
      secondary: "#38BDF8",
      caret: "#00FFFF",
      textTyped: "#10B981",
      textActive: "#38BDF8",
      textUntyped: "#1B3C48",
      error: "#FF3366",
      errorExtra: "#BE123C",
      border: "#091F28",
      glowAccent: "0 0 12px rgba(0, 255, 255, 0.4)",
    },
  },
  {
    id: "royal-gold",
    name: "Royal Forged Gold",
    subtitle: "80+ WPM Grandmaster",
    category: "milestone",
    requiredWpm: 80,
    tierLabel: "80 WPM",
    colors: {
      bgMain: "#0C0906",
      bgCard: "#15100B",
      bgCardAlt: "#1E160F",
      accent: "#EAB308",
      secondary: "#F59E0B",
      caret: "#F59E0B",
      textTyped: "#EAB308",
      textActive: "#FEF08A",
      textUntyped: "#574635",
      error: "#FF4444",
      errorExtra: "#991B1B",
      border: "#1E160F",
      glowAccent: "0 0 12px rgba(234, 179, 8, 0.4)",
    },
  },
  {
    id: "supernova",
    name: "Quantum Supernova",
    subtitle: "100+ WPM Legendary",
    category: "milestone",
    requiredWpm: 100,
    tierLabel: "100 WPM",
    colors: {
      bgMain: "#070102",
      bgCard: "#120406",
      bgCardAlt: "#220508",
      accent: "#FF003C",
      secondary: "#F97316",
      caret: "#F97316",
      textTyped: "#FF003C",
      textActive: "#FFFFFF",
      textUntyped: "#4E181D",
      error: "#FF4444",
      errorExtra: "#991B1B",
      border: "#220508",
      glowAccent: "0 0 16px rgba(255, 0, 60, 0.5)",
    },
  },
] as const;

export const FREE_THEMES: readonly ThemeDefinition[] = THEMES.filter(
  (t) => t.category === "free"
);

export const MILESTONE_THEMES: readonly ThemeDefinition[] = THEMES.filter(
  (t) => t.category === "milestone"
);

export const VALID_THEME_IDS: readonly ThemeId[] = THEMES.map((t) => t.id);

export const THEME_MILESTONE_MAP: ReadonlyArray<{ id: ThemeId; requiredWpm: number }> =
  THEMES.map((t) => ({ id: t.id, requiredWpm: t.requiredWpm }));

const themeListeners = new Set<() => void>();

export function getThemeById(id: string | null | undefined): ThemeDefinition {
  if (id === "serika-dark") {
    return THEMES[0];
  }
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export const MIN_MILESTONE_UNLOCK_ACCURACY = 85;
export const MIN_MILESTONE_UNLOCK_TIME_SECONDS = 15;
export const MIN_MILESTONE_UNLOCK_WORD_COUNT = 10;
export const MIN_MILESTONE_UNLOCK_WORD_CHARS = 30;
export const MAX_MILESTONE_UNLOCK_WPM = 260;

export interface MilestoneUnlockSavedRunInput {
  mode: string;
  modeValue: string;
  wpm: number;
  accuracy: number;
  elapsedMs?: number;
  keystrokeCount?: number;
  isRankedEligible?: boolean;
}

function hasValidCommonUnlockMetrics(
  wpm: number,
  accuracy: number,
  elapsedMs: number | undefined,
  keystrokes: number | undefined
): boolean {
  if (!Number.isFinite(wpm) || wpm <= 0 || wpm > MAX_MILESTONE_UNLOCK_WPM) {
    return false;
  }
  if (!Number.isFinite(accuracy) || accuracy < MIN_MILESTONE_UNLOCK_ACCURACY) {
    return false;
  }
  if (elapsedMs !== undefined && (!Number.isFinite(elapsedMs) || elapsedMs <= 0)) {
    return false;
  }
  if (keystrokes !== undefined && (!Number.isFinite(keystrokes) || keystrokes < 20)) {
    return false;
  }
  return true;
}

/**
 * Only standard time (>=15s) or words (>=10w) runs meeting minimum duration,
 * keystroke/character volume, and >=85% accuracy may unlock local milestone themes.
 */
export function isMilestoneUnlockEligibleResult(
  result: Pick<
    TestResult,
    | "netWpm"
    | "accuracy"
    | "elapsedMs"
    | "correctCharsForWpm"
    | "correctKeystrokes"
    | "completedWords"
    | "config"
  >
): boolean {
  if (
    !hasValidCommonUnlockMetrics(
      result.netWpm,
      result.accuracy,
      result.elapsedMs,
      result.correctKeystrokes
    )
  ) {
    return false;
  }

  if (result.config.mode === "time") {
    if (result.config.timeSeconds < MIN_MILESTONE_UNLOCK_TIME_SECONDS) {
      return false;
    }
    const minElapsedMs = Math.max(
      14_250,
      result.config.timeSeconds * 1000 - 750
    );
    return result.elapsedMs >= minElapsedMs;
  }

  if (result.config.mode === "words") {
    if (result.config.wordCount < MIN_MILESTONE_UNLOCK_WORD_COUNT) {
      return false;
    }
    return (
      result.completedWords >= result.config.wordCount &&
      result.completedWords >= MIN_MILESTONE_UNLOCK_WORD_COUNT &&
      result.elapsedMs >= 1_500 &&
      result.correctCharsForWpm >= MIN_MILESTONE_UNLOCK_WORD_CHARS
    );
  }

  return false;
}

/**
 * Validates saved/persisted run payloads (e.g. post-submit or guest OAuth return)
 * before propagating their WPM into local milestone theme unlocks.
 */
export function isMilestoneUnlockEligibleSavedRun(
  run: MilestoneUnlockSavedRunInput
): boolean {
  if (run.isRankedEligible === false) {
    return false;
  }
  if (
    !hasValidCommonUnlockMetrics(
      run.wpm,
      run.accuracy,
      run.elapsedMs,
      run.keystrokeCount
    )
  ) {
    return false;
  }

  if (run.mode === "time") {
    const seconds = Number(run.modeValue);
    if (!Number.isInteger(seconds) || seconds < MIN_MILESTONE_UNLOCK_TIME_SECONDS) {
      return false;
    }
    if (run.elapsedMs !== undefined) {
      const minElapsedMs = Math.max(14_250, seconds * 1000 - 750);
      if (run.elapsedMs < minElapsedMs) {
        return false;
      }
    }
    return true;
  }

  if (run.mode === "words") {
    const wordCount = Number(run.modeValue);
    if (!Number.isInteger(wordCount) || wordCount < MIN_MILESTONE_UNLOCK_WORD_COUNT) {
      return false;
    }
    if (run.elapsedMs !== undefined && run.elapsedMs < 1_500) {
      return false;
    }
    return true;
  }

  return false;
}

export function isThemeUnlocked(
  themeId: string | null | undefined,
  bestWpm: number
): boolean {
  const theme = getThemeById(themeId);
  return Math.max(0, Number.isFinite(bestWpm) ? bestWpm : 0) >= theme.requiredWpm;
}

export function getUnlockedThemeIds(bestWpm: number): ThemeId[] {
  const safeBest = Math.max(0, Number.isFinite(bestWpm) ? bestWpm : 0);
  return THEMES.filter((t) => safeBest >= t.requiredWpm).map((t) => t.id);
}

export function getNewlyUnlockedThemes(
  previousBestWpm: number,
  nextBestWpm: number
): ThemeDefinition[] {
  const prev = Math.max(0, Number.isFinite(previousBestWpm) ? previousBestWpm : 0);
  const next = Math.max(0, Number.isFinite(nextBestWpm) ? nextBestWpm : 0);
  if (next <= prev) return [];
  return MILESTONE_THEMES.filter(
    (t) => prev < t.requiredWpm && next >= t.requiredWpm
  );
}

export function resolveAllowedThemeId(
  requestedId: string | null | undefined,
  bestWpm: number
): ThemeId {
  const candidate = getThemeById(requestedId);
  return isThemeUnlocked(candidate.id, bestWpm) ? candidate.id : DEFAULT_THEME_ID;
}

export function notifyThemeListeners(): void {
  for (const listener of themeListeners) {
    listener();
  }
}

export function applyThemeToDocument(themeId: string): ThemeDefinition {
  const theme = getThemeById(themeId);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    if (document.body) {
      document.body.dataset.theme = theme.id;
    }
    const setProps = (el: HTMLElement) => {
      el.style.setProperty("--bg-main", theme.colors.bgMain);
      el.style.setProperty("--bg-card", theme.colors.bgCard);
      el.style.setProperty("--bg-card-alt", theme.colors.bgCardAlt);
      el.style.setProperty("--color-accent", theme.colors.accent);
      el.style.setProperty("--color-secondary", theme.colors.secondary);
      el.style.setProperty("--color-caret", theme.colors.caret);
      el.style.setProperty("--color-text-typed", theme.colors.textTyped);
      el.style.setProperty("--color-text-active", theme.colors.textActive);
      el.style.setProperty("--color-text-untyped", theme.colors.textUntyped);
      el.style.setProperty("--color-error", theme.colors.error);
      el.style.setProperty("--color-error-extra", theme.colors.errorExtra);
      el.style.setProperty("--color-border", theme.colors.border);
      el.style.setProperty("--glow-accent", theme.colors.glowAccent);
    };
    setProps(root);
  }
  return theme;
}

export function readStoredBestWpm(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(BEST_WPM_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function writeStoredBestWpm(bestWpm: number): number {
  const safe = Math.max(0, Number.isFinite(bestWpm) ? Math.floor(bestWpm) : 0);
  if (typeof window !== "undefined") {
    try {
      const current = readStoredBestWpm();
      const next = Math.max(current, safe);
      window.localStorage.setItem(BEST_WPM_STORAGE_KEY, String(next));
      return next;
    } catch {
      return safe;
    }
  }
  return safe;
}

export function readSeenUnlockedThemeIds(): Set<ThemeId> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(SEEN_UNLOCKS_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    const valid = new Set(VALID_THEME_IDS);
    return new Set(
      arr.filter((v): v is ThemeId => typeof v === "string" && valid.has(v as ThemeId))
    );
  } catch {
    return new Set();
  }
}

export function markUnlockedThemesSeen(ids: readonly ThemeId[]): void {
  if (typeof window === "undefined" || ids.length === 0) return;
  try {
    const existing = readSeenUnlockedThemeIds();
    for (const id of ids) existing.add(id);
    window.localStorage.setItem(
      SEEN_UNLOCKS_STORAGE_KEY,
      JSON.stringify(Array.from(existing))
    );
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function selectAndPersistTheme(
  themeId: string,
  bestWpm = readStoredBestWpm()
): ThemeDefinition {
  const allowedId = resolveAllowedThemeId(themeId, bestWpm);
  const theme = applyThemeToDocument(allowedId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme.id);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  notifyThemeListeners();
  return theme;
}

export function readStoredThemeId(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME_ID;
  try {
    const saved =
      window.localStorage.getItem(THEME_STORAGE_KEY) ||
      document.documentElement.dataset.theme;
    const best = readStoredBestWpm();
    return resolveAllowedThemeId(saved, best);
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function getServerThemeId(): ThemeId {
  return DEFAULT_THEME_ID;
}

export function getServerBestWpm(): number {
  return 0;
}

export function subscribeTheme(callback: () => void): () => void {
  themeListeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      themeListeners.delete(callback);
    };
  }

  const handleStorage = (e: StorageEvent) => {
    if (
      e.key === THEME_STORAGE_KEY ||
      e.key === BEST_WPM_STORAGE_KEY
    ) {
      applyThemeToDocument(readStoredThemeId());
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    themeListeners.delete(callback);
    window.removeEventListener("storage", handleStorage);
  };
}
