"use client";

import { useEffect, useRef, useState } from "react";
import type { ThemeId } from "@/lib/themes";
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
        <path d="M4.75 6.25 7 8 4.75 9.75M8.25 9.75h3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // Classic Monkeytype keyboard icon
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
  const { themeId, theme: activeTheme, themes, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const handleSelectTheme = (nextId: ThemeId) => {
    setTheme(nextId);
    setIsOpen(false);
    onThemeApplied?.();
  };

  const menuPositionClass =
    placement === "footer"
      ? "bottom-full right-0 mb-2.5"
      : "top-full right-0 mt-2";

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
          setIsOpen((prev) => !prev);
          onThemeApplied?.();
        }}
        className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-xs transition-colors duration-200 cursor-pointer ${
          isOpen
            ? "border-accent/60 bg-bg-card text-accent"
            : "border-theme-border bg-bg-card/80 text-text-active hover:border-accent/50 hover:text-accent"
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
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: activeTheme.colors.accent }}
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
          aria-label="Built-in themes"
          data-testid="theme-menu"
          className={`absolute z-40 w-68 rounded-xl border border-theme-border bg-bg-card p-1.5 shadow-2xl transition-colors duration-200 ${menuPositionClass}`}
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-text-untyped">
            <span>select theme</span>
            <span className="text-[10px] text-secondary">{activeTheme.subtitle}</span>
          </div>

          <div className="flex flex-col gap-1">
            {themes.map((option) => {
              const selected = option.id === themeId;
              const hasSecondarySwatch =
                option.colors.secondary.toLowerCase() !==
                option.colors.accent.toLowerCase();

              return (
                <button
                  key={option.id}
                  type="button"
                  tabIndex={-1}
                  role="option"
                  aria-selected={selected}
                  data-testid={`theme-option-${option.id}`}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectTheme(option.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-mono text-xs transition-colors duration-150 cursor-pointer ${
                    selected
                      ? "bg-bg-card-alt text-accent ring-1 ring-accent/45 font-semibold"
                      : "text-text-active hover:bg-bg-card-alt/60"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={
                        selected ? "text-accent" : "text-text-untyped"
                      }
                    >
                      <ThemeIcon themeId={option.id} className="h-4 w-4" />
                    </span>
                    <span className="flex flex-col items-start truncate">
                      <span className="truncate leading-tight">{option.name}</span>
                      <span className="text-[10px] font-normal text-text-untyped">
                        {option.subtitle}
                      </span>
                    </span>
                  </span>

                  <span className="ml-2 flex items-center gap-2">
                    <span
                      className="flex items-center gap-1"
                      aria-hidden="true"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full ring-1 ring-white/15"
                        style={{ backgroundColor: option.colors.bgMain }}
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: option.colors.accent }}
                      />
                      {hasSecondarySwatch && (
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: option.colors.secondary }}
                        />
                      )}
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: option.colors.textTyped }}
                      />
                    </span>

                    <span className="flex h-4 w-4 items-center justify-center">
                      {selected && (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 16 16"
                          fill="none"
                          className="h-3.5 w-3.5 text-accent"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path
                            d="M3.25 8.5 6.5 11.75 12.75 4.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
