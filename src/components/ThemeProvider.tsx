"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  FREE_THEMES,
  MILESTONE_THEMES,
  THEMES,
  applyThemeToDocument,
  getNewlyUnlockedThemes,
  getServerBestWpm,
  getServerThemeId,
  getThemeById,
  getUnlockedThemeIds,
  isThemeUnlocked,
  markUnlockedThemesSeen,
  notifyThemeListeners,
  readSeenUnlockedThemeIds,
  readStoredBestWpm,
  readStoredThemeId,
  selectAndPersistTheme,
  subscribeTheme,
  writeStoredBestWpm,
  type ThemeDefinition,
  type ThemeId,
} from "@/lib/themes";

interface ThemeContextValue {
  themeId: ThemeId;
  theme: ThemeDefinition;
  themes: readonly ThemeDefinition[];
  freeThemes: readonly ThemeDefinition[];
  milestoneThemes: readonly ThemeDefinition[];
  bestWpm: number;
  unlockedThemeIds: ThemeId[];
  isUnlocked: (id: ThemeId) => boolean;
  setTheme: (themeId: ThemeId) => boolean;
  syncAccountBestWpm: (accountBestWpm: number | null | undefined) => void;
  recordCompletedTestWpm: (wpm: number) => ThemeDefinition[];
  dismissUnlockToast: (themeId: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const themeId = useSyncExternalStore(
    subscribeTheme,
    readStoredThemeId,
    getServerThemeId
  );

  const bestWpm = useSyncExternalStore(
    subscribeTheme,
    readStoredBestWpm,
    getServerBestWpm
  );

  const [unlockToasts, setUnlockToasts] = useState<ThemeDefinition[]>([]);

  useEffect(() => {
    applyThemeToDocument(themeId);
  }, [themeId]);

  const setTheme = useCallback(
    (nextId: ThemeId): boolean => {
      const currentBest = readStoredBestWpm();
      if (!isThemeUnlocked(nextId, currentBest)) {
        return false;
      }
      selectAndPersistTheme(nextId, currentBest);
      return true;
    },
    []
  );

  const syncAccountBestWpm = useCallback(
    (accountBestWpm: number | null | undefined) => {
      if (
        typeof accountBestWpm !== "number" ||
        !Number.isFinite(accountBestWpm) ||
        accountBestWpm <= 0
      ) {
        return;
      }

      const prevBest = readStoredBestWpm();
      const mergedBest = Math.max(prevBest, Math.floor(accountBestWpm));
      if (mergedBest > prevBest) {
        writeStoredBestWpm(mergedBest);
        const alreadyUnlocked = getUnlockedThemeIds(mergedBest);
        markUnlockedThemesSeen(alreadyUnlocked);
        notifyThemeListeners();
      }
    },
    []
  );

  const recordCompletedTestWpm = useCallback(
    (wpm: number): ThemeDefinition[] => {
      const cleanWpm = Math.max(0, Number.isFinite(wpm) ? Math.floor(wpm) : 0);
      if (cleanWpm <= 0) return [];

      const prevBest = readStoredBestWpm();
      const nextBest = writeStoredBestWpm(Math.max(prevBest, cleanWpm));
      const seen = readSeenUnlockedThemeIds();
      const crossed = getNewlyUnlockedThemes(prevBest, nextBest);
      const newlyUnlocked = MILESTONE_THEMES.filter(
        (t) =>
          (crossed.some((c) => c.id === t.id) || nextBest >= t.requiredWpm) &&
          !seen.has(t.id)
      );

      if (newlyUnlocked.length > 0) {
        markUnlockedThemesSeen(newlyUnlocked.map((t) => t.id));
        setUnlockToasts((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          const uniqueAdditions = newlyUnlocked.filter(
            (item) => !existingIds.has(item.id)
          );
          return [...prev, ...uniqueAdditions];
        });
      }

      notifyThemeListeners();
      return newlyUnlocked;
    },
    []
  );

  const dismissUnlockToast = useCallback((id: ThemeId) => {
    setUnlockToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const isUnlockedCheck = useCallback(
    (id: ThemeId) => isThemeUnlocked(id, bestWpm),
    [bestWpm]
  );

  const unlockedThemeIds = useMemo(
    () => getUnlockedThemeIds(bestWpm),
    [bestWpm]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      theme: getThemeById(themeId),
      themes: THEMES,
      freeThemes: FREE_THEMES,
      milestoneThemes: MILESTONE_THEMES,
      bestWpm,
      unlockedThemeIds,
      isUnlocked: isUnlockedCheck,
      setTheme,
      syncAccountBestWpm,
      recordCompletedTestWpm,
      dismissUnlockToast,
    }),
    [
      bestWpm,
      dismissUnlockToast,
      isUnlockedCheck,
      recordCompletedTestWpm,
      setTheme,
      syncAccountBestWpm,
      themeId,
      unlockedThemeIds,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}

      {unlockToasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Milestone theme unlocks"
          data-testid="milestone-unlock-toast-stack"
          className="pointer-events-none fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
        >
          {unlockToasts.map((unlocked) => (
            <div
              key={unlocked.id}
              role="status"
              data-testid={`milestone-unlock-toast-${unlocked.id}`}
              className="pointer-events-auto animate-milestone-pop rounded-2xl border border-theme-border bg-bg-card p-4 shadow-2xl transition-colors duration-200"
              style={{
                borderColor: unlocked.colors.accent,
                boxShadow:
                  unlocked.colors.glowAccent !== "none"
                    ? unlocked.colors.glowAccent
                    : undefined,
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-[11px] font-bold"
                    style={{
                      backgroundColor: unlocked.colors.bgCardAlt,
                      color: unlocked.colors.accent,
                      border: `1px solid ${unlocked.colors.accent}`,
                    }}
                  >
                    {unlocked.requiredWpm}+
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold leading-snug text-text-active">
                      🎉 Achievement Unlocked: {unlocked.name} Theme now available!
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-text-untyped">
                      {unlocked.requiredWpm}+ WPM speed milestone reached
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => dismissUnlockToast(unlocked.id)}
                  aria-label={`Dismiss ${unlocked.name} unlock notification`}
                  className="rounded-md px-1.5 py-0.5 font-mono text-xs text-text-untyped transition-colors hover:bg-bg-card-alt hover:text-text-active cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  data-testid={`equip-unlocked-${unlocked.id}`}
                  onClick={() => {
                    setTheme(unlocked.id);
                    dismissUnlockToast(unlocked.id);
                  }}
                  className="rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: unlocked.colors.accent,
                    color: unlocked.colors.bgMain,
                  }}
                >
                  Equip {unlocked.name}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
