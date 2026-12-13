"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_THEME_ID,
  THEMES,
  applyThemeToDocument,
  getThemeById,
  readStoredThemeId,
  selectAndPersistTheme,
  subscribeTheme,
} from "@/lib/themes";

interface ThemeSwitcherProps {
  onThemeApplied?: () => void;
}

export function ThemeSwitcher({ onThemeApplied }: ThemeSwitcherProps) {
  const activeThemeId = useSyncExternalStore(
    subscribeTheme,
    readStoredThemeId,
    () => DEFAULT_THEME_ID
  );
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyThemeToDocument(activeThemeId);
  }, [activeThemeId]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        onThemeApplied?.();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setIsOpen(false);
        onThemeApplied?.();
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, [isOpen, onThemeApplied]);

  const handleSelectTheme = (themeId: string) => {
    selectAndPersistTheme(themeId);
    setIsOpen(false);
    onThemeApplied?.();
  };

  const activeTheme = getThemeById(activeThemeId);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      {isOpen && (
        <div
          role="listbox"
          aria-label="Built-in themes"
          data-testid="theme-menu"
          className="absolute bottom-full right-0 z-30 mb-2.5 w-60 rounded-xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-1.5 shadow-xl"
        >
          <div className="px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[var(--sub-color)]">
            theme
          </div>
          <div className="flex flex-col gap-0.5">
            {THEMES.map((theme) => {
              const selected = theme.id === activeTheme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  tabIndex={-1}
                  role="option"
                  aria-selected={selected}
                  data-testid={`theme-option-${theme.id}`}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectTheme(theme.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                    selected
                      ? "bg-[var(--bg-color)] text-[var(--main-color)] font-medium"
                      : "text-[var(--text-color)] hover:bg-[var(--bg-color)]/60"
                  }`}
                >
                  <span className="truncate">{theme.name.toLowerCase()}</span>
                  <span className="ml-2 flex items-center gap-1" aria-hidden="true">
                    <span
                      className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: theme.colors.bg }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: theme.colors.main }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: theme.colors.text }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        tabIndex={-1}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        data-testid="theme-switcher-trigger"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          setIsOpen((prev) => !prev);
          onThemeApplied?.();
        }}
        className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1 font-mono text-xs text-[var(--sub-color)] transition-colors hover:bg-[var(--sub-alt-color)] hover:text-[var(--text-color)] cursor-pointer"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className="h-3.5 w-3.5 text-[var(--main-color)]"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path
            d="M8 1.75A6.25 6.25 0 0 0 1.75 8c0 2.9 2.15 5.25 5.25 5.25.95 0 1.5-.6 1.5-1.35 0-.4-.15-.7-.4-1-.25-.3-.35-.6-.35-.95 0-.7.55-1.2 1.3-1.2h1.65c1.95 0 3.55-1.45 3.55-3.45C14.25 3.25 11.4 1.75 8 1.75Z"
            strokeLinejoin="round"
          />
          <circle cx="5.2" cy="7.2" r="0.7" fill="currentColor" stroke="none" />
          <circle cx="7.4" cy="5.1" r="0.7" fill="currentColor" stroke="none" />
          <circle cx="10.2" cy="5.5" r="0.7" fill="currentColor" stroke="none" />
        </svg>
        <span>{activeTheme.name.toLowerCase()}</span>
      </button>
    </div>
  );
}
