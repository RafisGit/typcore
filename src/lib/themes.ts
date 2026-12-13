export interface ThemeDefinition {
  id: string;
  name: string;
  colors: {
    bg: string;
    subAlt: string;
    main: string;
    caret: string;
    sub: string;
    text: string;
    error: string;
    errorExtra: string;
  };
}

export const THEME_STORAGE_KEY = "typcore-theme";
export const DEFAULT_THEME_ID = "serika-dark";

export const THEMES: readonly ThemeDefinition[] = [
  {
    id: "serika-dark",
    name: "Serika Dark",
    colors: {
      bg: "#323437",
      subAlt: "#2c2e31",
      main: "#e2b714",
      caret: "#e2b714",
      sub: "#646669",
      text: "#d1d0c5",
      error: "#ca4754",
      errorExtra: "#8f2f39",
    },
  },
  {
    id: "dark-default",
    name: "Dark Default",
    colors: {
      bg: "#111317",
      subAlt: "#1a1d24",
      main: "#38bdf8",
      caret: "#38bdf8",
      sub: "#5c6475",
      text: "#e6edf3",
      error: "#f87171",
      errorExtra: "#b91c1c",
    },
  },
  {
    id: "dracula",
    name: "Dracula",
    colors: {
      bg: "#282a36",
      subAlt: "#21222c",
      main: "#bd93f9",
      caret: "#ff79c6",
      sub: "#6272a4",
      text: "#f8f8f2",
      error: "#ff5555",
      errorExtra: "#aa2c39",
    },
  },
  {
    id: "nord",
    name: "Nord",
    colors: {
      bg: "#242933",
      subAlt: "#2e3440",
      main: "#88c0d0",
      caret: "#eceff4",
      sub: "#616e88",
      text: "#eceff4",
      error: "#bf616a",
      errorExtra: "#8c3b43",
    },
  },
  {
    id: "matrix",
    name: "Matrix",
    colors: {
      bg: "#080c08",
      subAlt: "#0f170f",
      main: "#15ff00",
      caret: "#15ff00",
      sub: "#2c5927",
      text: "#a7f3a0",
      error: "#ff334b",
      errorExtra: "#9b1c2d",
    },
  },
  {
    id: "light-minimal",
    name: "Light Minimal",
    colors: {
      bg: "#f5f5f2",
      subAlt: "#eaeae5",
      main: "#d97706",
      caret: "#18181b",
      sub: "#a1a1aa",
      text: "#18181b",
      error: "#dc2626",
      errorExtra: "#991b1b",
    },
  },
  {
    id: "mocha",
    name: "Catppuccin Mocha",
    colors: {
      bg: "#1e1e2e",
      subAlt: "#181825",
      main: "#cba6f7",
      caret: "#f5e0dc",
      sub: "#6c7086",
      text: "#cdd6f4",
      error: "#f38ba8",
      errorExtra: "#b84f6e",
    },
  },
] as const;

const themeListeners = new Set<() => void>();

export function getThemeById(id: string | null | undefined): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function applyThemeToDocument(themeId: string): ThemeDefinition {
  const theme = getThemeById(themeId);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    root.style.setProperty("--bg-color", theme.colors.bg);
    root.style.setProperty("--sub-alt-color", theme.colors.subAlt);
    root.style.setProperty("--main-color", theme.colors.main);
    root.style.setProperty("--caret-color", theme.colors.caret);
    root.style.setProperty("--sub-color", theme.colors.sub);
    root.style.setProperty("--text-color", theme.colors.text);
    root.style.setProperty("--error-color", theme.colors.error);
    root.style.setProperty("--error-extra-color", theme.colors.errorExtra);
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

export function readStoredThemeId(): string {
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
