export type ThemeId = "monkeytype" | "evergreen" | "amber";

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
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  colors: ThemeColors;
}

export const THEME_STORAGE_KEY = "typcore-theme";
export const DEFAULT_THEME_ID: ThemeId = "monkeytype";

export const THEMES: readonly ThemeDefinition[] = [
  {
    id: "monkeytype",
    name: "Monkeytype",
    subtitle: "Classic Dark",
    colors: {
      bgMain: "#1e1e24",
      bgCard: "#2c2b30",
      bgCardAlt: "#1a1a1f",
      accent: "#e2b714",
      secondary: "#e2b714",
      caret: "#e2b714",
      textTyped: "#d1d0c5",
      textActive: "#d1d0c5",
      textUntyped: "#646669",
      error: "#ca4754",
      errorExtra: "#8f2f39",
      border: "rgba(209, 208, 197, 0.1)",
    },
  },
  {
    id: "evergreen",
    name: "Nordic Evergreen",
    subtitle: "Deep Forest",
    colors: {
      bgMain: "#121B16",
      bgCard: "#1C2E25",
      bgCardAlt: "#17241E",
      accent: "#2DD4BF",
      secondary: "#E29578",
      caret: "#2DD4BF",
      textTyped: "#4ADE80",
      textActive: "#F0EAD6",
      textUntyped: "#52796F",
      error: "#EF4444",
      errorExtra: "#991B1B",
      border: "rgba(240, 234, 214, 0.12)",
    },
  },
  {
    id: "amber",
    name: "Retro Amber",
    subtitle: "Copper Terminal",
    colors: {
      bgMain: "#16120E",
      bgCard: "#261E17",
      bgCardAlt: "#1E1712",
      accent: "#F59E0B",
      secondary: "#EA580C",
      caret: "#F59E0B",
      textTyped: "#EA580C",
      textActive: "#FDE68A",
      textUntyped: "#6B5542",
      error: "#DC2626",
      errorExtra: "#991B1B",
      border: "rgba(253, 230, 138, 0.12)",
    },
  },
] as const;

export const VALID_THEME_IDS: readonly ThemeId[] = THEMES.map((t) => t.id);

const themeListeners = new Set<() => void>();

export function getThemeById(id: string | null | undefined): ThemeDefinition {
  if (id === "serika-dark") {
    return THEMES[0];
  }
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function applyThemeToDocument(themeId: string): ThemeDefinition {
  const theme = getThemeById(themeId);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    root.style.setProperty("--bg-main", theme.colors.bgMain);
    root.style.setProperty("--bg-card", theme.colors.bgCard);
    root.style.setProperty("--bg-card-alt", theme.colors.bgCardAlt);
    root.style.setProperty("--color-accent", theme.colors.accent);
    root.style.setProperty("--color-secondary", theme.colors.secondary);
    root.style.setProperty("--color-caret", theme.colors.caret);
    root.style.setProperty("--color-text-typed", theme.colors.textTyped);
    root.style.setProperty("--color-text-active", theme.colors.textActive);
    root.style.setProperty("--color-text-untyped", theme.colors.textUntyped);
    root.style.setProperty("--color-error", theme.colors.error);
    root.style.setProperty("--color-error-extra", theme.colors.errorExtra);
    root.style.setProperty("--color-border", theme.colors.border);
  }
  return theme;
}

export function selectAndPersistTheme(themeId: string): ThemeDefinition {
  const theme = applyThemeToDocument(themeId);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme.id);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  for (const listener of themeListeners) {
    listener();
  }
  return theme;
}

export function readStoredThemeId(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME_ID;
  try {
    const saved =
      localStorage.getItem(THEME_STORAGE_KEY) ||
      document.documentElement.dataset.theme;
    return getThemeById(saved).id;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function getServerThemeId(): ThemeId {
  return DEFAULT_THEME_ID;
}

export function subscribeTheme(callback: () => void): () => void {
  themeListeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      themeListeners.delete(callback);
    };
  }

  const handleStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) {
      applyThemeToDocument(e.newValue ?? DEFAULT_THEME_ID);
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    themeListeners.delete(callback);
    window.removeEventListener("storage", handleStorage);
  };
}
