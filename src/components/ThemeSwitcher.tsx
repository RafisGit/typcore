"use client";

import { useEffect, useRef, useState } from "react";
import type { ThemeDefinition, ThemeId } from "@/lib/themes";
import { useTheme } from "./ThemeProvider";

interface ThemeSwitcherProps {
  onThemeApplied?: () => void;
  placement?: "header" | "footer";
}

function ThemeIcon({
  themeId,
  className = "h-3.5 w-3.5",
}: {
  themeId: ThemeId;
  className?: string;
}) {
  if (themeId === "evergreen") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path
          d="M13 3C8.5 3 4.75 5.4 4.25 10.75M4.25 10.75C6.8 11.4 12.25 10.35 13 3ZM4.25 10.75 2.75 13M6.25 8.75l3-3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (themeId === "amber") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <rect x="2" y="2.75" width="12" height="10.5" rx="2" />
        <path
          d="M4.75 6.25 7 8 4.75 9.75M8.25 9.75h3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (themeId === "nebula") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path
          d="m8 1.75 1.35 3.65L13 6.75l-3.65 1.35L8 11.75 6.65 8.1 3 6.75l3.65-1.35L8 1.75Z"
          strokeLinejoin="round"
        />
        <circle cx="12.5" cy="12" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (themeId === "abyss") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path
          d="M2.25 6.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 2.5-1.5 2.5-1.5M2.25 10.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 2.5-1.5 2.5-1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (themeId === "royal-gold") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path
          d="M2.5 11.75 3.5 5l3 2.75L8 4l1.5 3.75L12.5 5l1 6.75h-11Z"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (themeId === "supernova") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className={className}
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <circle cx="8" cy="8" r="2.25" />
        <path
          d="M8 1.75v2M8 12.25v2M1.75 8h2M12.25 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect x="1.75" y="3.5" width="12.5" height="9" rx="1.75" />
      <path d="M4.25 6.5h1M7.5 6.5h1M10.75 6.5h1M5 9.5h6" strokeLinecap="round" />
    </svg>
  );
}

export function ThemeSwitcher({
  onThemeApplied,
  placement = "header",
}: ThemeSwitcherProps) {
  const {
    themeId,
    theme: activeTheme,
    freeThemes,
    milestoneThemes,
    bestWpm,
    unlockedThemeIds,
    isUnlocked,
    setTheme,
  } = useTheme();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [lockedHint, setLockedHint] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setLockedHint(null);
        onThemeApplied?.();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setIsOpen(false);
        setLockedHint(null);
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

  const handleSelectOption = (option: ThemeDefinition) => {
    if (!isUnlocked(option.id)) {
      setLockedHint(
        `Achieve ${option.requiredWpm}+ WPM to unlock ${option.name}.`
      );
      return;
    }

    setTheme(option.id);
    setLockedHint(null);
    setIsOpen(false);
    onThemeApplied?.();
  };

  const menuPositionClass =
    placement === "footer"
      ? "bottom-full right-0 mb-2.5"
      : "top-full right-0 mt-2";

  const renderThemeOption = (option: ThemeDefinition) => {
    const selected = option.id === themeId;
    const unlocked = isUnlocked(option.id);
    const unlockTooltip = unlocked
      ? `${option.name} — Unlocked`
      : `Achieve ${option.requiredWpm}+ WPM to unlock`;

    return (
      <button
        key={option.id}
        type="button"
        tabIndex={-1}
        role="option"
        aria-selected={selected}
        aria-disabled={!unlocked}
        title={unlockTooltip}
        data-testid={`theme-option-${option.id}`}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => handleSelectOption(option)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 font-mono text-xs transition-colors duration-150 ${
          !unlocked
            ? "cursor-not-allowed bg-bg-card-alt/30 text-text-untyped opacity-80 hover:bg-bg-card-alt/50"
            : selected
            ? "cursor-pointer bg-bg-card-alt text-accent ring-1 ring-accent/45 font-semibold"
            : "cursor-pointer text-text-active hover:bg-bg-card-alt/65"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {/* Preview color circle */}
          <span
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
            style={{
              backgroundColor: option.colors.bgMain,
              borderColor: option.colors.accent,
              color: option.colors.accent,
              boxShadow:
                unlocked && option.colors.glowAccent !== "none"
                  ? option.colors.glowAccent
                  : undefined,
            }}
          >
            {unlocked ? (
              <ThemeIcon themeId={option.id} className="h-3.5 w-3.5" />
            ) : (
              <span className="text-[11px] leading-none" aria-hidden="true">
                🔒
              </span>
            )}
          </span>

          <span className="flex min-w-0 flex-col items-start truncate">
            <span className="truncate leading-tight">{option.name}</span>
            <span className="truncate text-[10px] font-normal text-text-untyped">
              {unlocked
                ? option.subtitle
                : `Achieve ${option.requiredWpm}+ WPM to unlock`}
            </span>
          </span>
        </span>

        <span className="ml-1 flex shrink-0 items-center gap-1.5">
          {option.category === "milestone" && (
            <span
              data-testid={`theme-badge-${option.id}`}
              className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
              style={
                unlocked
                  ? {
                      borderColor: option.colors.accent,
                      color: option.colors.accent,
                      backgroundColor: option.colors.bgMain,
                    }
                  : {
                      borderColor: "var(--color-border)",
                      color: "var(--color-text-untyped)",
                    }
              }
            >
              {unlocked ? "Unlocked" : option.tierLabel ?? `${option.requiredWpm} WPM`}
            </span>
          )}

          {option.category === "free" && !selected && (
            <span className="rounded-md border border-theme-border px-1.5 py-0.5 text-[10px] text-text-untyped">
              Unlocked
            </span>
          )}

          {selected && unlocked && (
            <span
              data-testid={`theme-active-check-${option.id}`}
              className="flex h-4 w-4 items-center justify-center rounded-full bg-accent/15 text-accent"
              aria-label="Active theme"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className="h-3 w-3"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path
                  d="M3.25 8.5 6.5 11.75 12.75 4.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          )}
        </span>
      </button>
    );
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        tabIndex={-1}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Theme: ${activeTheme.name}`}
        data-testid="theme-switcher-trigger"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          setIsOpen((prev) => {
            if (prev) setLockedHint(null);
            return !prev;
          });
          onThemeApplied?.();
        }}
        className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-xs transition-colors duration-200 cursor-pointer ${
          isOpen
            ? "border-accent bg-bg-card text-accent"
            : "border-theme-border bg-bg-card text-text-active hover:border-accent/60 hover:text-accent"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className="h-3.5 w-3.5 text-accent"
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
        <span className="hidden sm:inline">{activeTheme.name}</span>
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{
            backgroundColor: activeTheme.colors.accent,
            boxShadow:
              activeTheme.colors.glowAccent !== "none"
                ? activeTheme.colors.glowAccent
                : undefined,
          }}
          aria-hidden="true"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className={`h-3 w-3 text-text-untyped transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Themes and milestone rewards"
          data-testid="theme-menu"
          className={`absolute z-40 w-80 rounded-xl border border-theme-border bg-bg-card p-2 shadow-2xl transition-colors duration-200 ${menuPositionClass}`}
        >
          <div className="mb-1.5 flex items-center justify-between border-b border-theme-border px-2 pb-1.5 font-mono text-[11px] text-text-untyped">
            <span className="uppercase tracking-wider">themes</span>
            <span data-testid="theme-pb-summary" className="tabular-nums text-accent">
              PB {bestWpm} WPM · {unlockedThemeIds.length}/7
            </span>
          </div>

          <div className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto pr-0.5">
            <div>
              <p className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-untyped">
                Free Themes
              </p>
              <div className="flex flex-col gap-1">
                {freeThemes.map(renderThemeOption)}
              </div>
            </div>

            <div className="border-t border-theme-border pt-1.5">
              <p className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-untyped">
                Milestone Rewards
              </p>
              <div className="flex flex-col gap-1">
                {milestoneThemes.map(renderThemeOption)}
              </div>
            </div>
          </div>

          {lockedHint && (
            <p
              data-testid="theme-locked-hint"
              className="mt-2 rounded-lg border border-theme-border bg-bg-card-alt px-2.5 py-1.5 font-mono text-[11px] text-accent"
            >
              {lockedHint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export const ThemeDropdown = ThemeSwitcher;
export const ThemePicker = ThemeSwitcher;
