"use client";

import { memo, useEffect, useRef, useState } from "react";
import {
  QUOTE_LENGTH_OPTIONS,
  WORD_LANGUAGE_OPTIONS,
  type QuoteLengthFilter,
  type WordLanguage,
} from "@/lib/test-config-meta";
import {
  TIMED_OPTIONS,
  WORD_COUNT_OPTIONS,
  type TestConfig,
  type TestMode,
  type TimedOption,
  type WordCountOption,
} from "@/lib/typing-engine";

interface ModeBarProps {
  config: TestConfig;
  onSelectMode: (mode: TestMode) => void;
  onSelectTime: (seconds: TimedOption) => void;
  onSelectWordCount: (count: WordCountOption) => void;
  onSelectLanguage: (language: WordLanguage) => void;
  onTogglePunctuation: () => void;
  onToggleNumbers: () => void;
  onSelectQuoteLength: (length: QuoteLengthFilter) => void;
  onOpenQuoteBrowser: () => void;
  onOpenCustomModal: () => void;
  onFocusRestore?: () => void;
}

export const ModeBar = memo(function ModeBar({
  config,
  onSelectMode,
  onSelectTime,
  onSelectWordCount,
  onSelectLanguage,
  onTogglePunctuation,
  onToggleNumbers,
  onSelectQuoteLength,
  onOpenQuoteBrowser,
  onOpenCustomModal,
  onFocusRestore,
}: ModeBarProps) {
  const [langMenuOpen, setLangMenuOpen] = useState<boolean>(false);
  const langContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!langMenuOpen) return;

    const handleOutside = (e: PointerEvent) => {
      if (
        langContainerRef.current &&
        !langContainerRef.current.contains(e.target as Node)
      ) {
        setLangMenuOpen(false);
        onFocusRestore?.();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setLangMenuOpen(false);
        onFocusRestore?.();
      }
    };

    document.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, [langMenuOpen, onFocusRestore]);

  const activeLanguage = config.language ?? "english_200";
  const activeLanguageMeta =
    WORD_LANGUAGE_OPTIONS.find((opt) => opt.id === activeLanguage) ??
    WORD_LANGUAGE_OPTIONS[0];
  const englishOptions = WORD_LANGUAGE_OPTIONS.filter(
    (opt) => opt.group === "english"
  );
  const codeOptions = WORD_LANGUAGE_OPTIONS.filter(
    (opt) => opt.group === "code"
  );
  const preventFocusSteal = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
  };

  const supportsModifiers =
    config.mode === "time" || config.mode === "words";

  return (
    <nav
      aria-label="Test mode selector"
      className="mx-auto inline-flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-theme-border bg-bg-card px-3 py-1.5 font-mono text-xs transition-colors duration-200 sm:gap-2 sm:px-4 sm:py-2 sm:text-[13px]"
    >
      {/* Word stream modifiers (Punctuation & Numbers) */}
      {supportsModifiers && (
        <>
          <div className="flex items-center gap-0.5" role="group" aria-label="Word modifiers">
            <button
              type="button"
              tabIndex={-1}
              data-testid="modifier-punctuation"
              onPointerDown={preventFocusSteal}
              onClick={onTogglePunctuation}
              aria-pressed={config.punctuation}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors cursor-pointer ${
                config.punctuation
                  ? "bg-bg-card-alt text-accent font-medium"
                  : "text-text-untyped hover:text-text-active"
              }`}
            >
              <span aria-hidden="true">@</span>
              <span>punctuation</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="modifier-numbers"
              onPointerDown={preventFocusSteal}
              onClick={onToggleNumbers}
              aria-pressed={config.numbers}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors cursor-pointer ${
                config.numbers
                  ? "bg-bg-card-alt text-accent font-medium"
                  : "text-text-untyped hover:text-text-active"
              }`}
            >
              <span aria-hidden="true">#</span>
              <span>numbers</span>
            </button>

            <div ref={langContainerRef} className="relative ml-0.5 inline-flex items-center">
              <button
                type="button"
                tabIndex={-1}
                data-testid="language-selector-trigger"
                aria-haspopup="listbox"
                aria-expanded={langMenuOpen}
                aria-label={`Word or code set: ${activeLanguageMeta.label}`}
                onPointerDown={preventFocusSteal}
                onClick={() => setLangMenuOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors cursor-pointer ${
                  activeLanguage !== "english_200" || langMenuOpen
                    ? "bg-bg-card-alt text-accent font-medium"
                    : "text-text-untyped hover:text-text-active"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3 w-3"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path
                    d="M5.25 4.5 2 8l3.25 3.5M10.75 4.5 14 8l-3.25 3.5M9 3.25 7 12.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{activeLanguageMeta.shortLabel}</span>
              </button>

              {langMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Select word or code set"
                  data-testid="language-menu"
                  className="absolute left-0 top-full z-40 mt-2 w-56 rounded-xl border border-theme-border bg-bg-card p-1.5 shadow-2xl"
                >
                  <p className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-untyped">
                    English
                  </p>
                  <div className="flex flex-col gap-0.5">
                    {englishOptions.map((opt) => {
                      const selected = opt.id === activeLanguage;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          tabIndex={-1}
                          aria-selected={selected}
                          data-testid={`language-option-${opt.id}`}
                          onPointerDown={preventFocusSteal}
                          onClick={() => {
                            setLangMenuOpen(false);
                            onSelectLanguage(opt.id);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition-colors cursor-pointer ${
                            selected
                              ? "bg-bg-card-alt font-semibold text-accent"
                              : "text-text-active hover:bg-bg-card-alt/65"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {selected && <span className="text-[10px]">✓</span>}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-1 border-t border-theme-border pt-1">
                    <p className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-untyped">
                      Code &amp; SQL
                    </p>
                    <div className="flex flex-col gap-0.5">
                      {codeOptions.map((opt) => {
                        const selected = opt.id === activeLanguage;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="option"
                            tabIndex={-1}
                            aria-selected={selected}
                            data-testid={`language-option-${opt.id}`}
                            onPointerDown={preventFocusSteal}
                            onClick={() => {
                              setLangMenuOpen(false);
                              onSelectLanguage(opt.id);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition-colors cursor-pointer ${
                              selected
                                ? "bg-bg-card-alt font-semibold text-accent"
                                : "text-text-active hover:bg-bg-card-alt/65"
                            }`}
                          >
                            <span>{opt.label}</span>
                            {selected && <span className="text-[10px]">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <span aria-hidden="true" className="mx-1 h-4 w-px bg-theme-border" />
        </>
      )}

      {/* Primary test modes */}
      <div className="flex items-center gap-0.5" role="group" aria-label="Test modes">
        <button
          type="button"
          tabIndex={-1}
          data-testid="mode-time"
          onPointerDown={preventFocusSteal}
          onClick={() => onSelectMode("time")}
          aria-pressed={config.mode === "time"}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
            config.mode === "time"
              ? "text-accent font-medium"
              : "text-text-untyped hover:text-text-active"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <circle cx="8" cy="8.5" r="5.5" />
            <path d="M8 5.5V8.5L10 9.75" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M6.5 1.75H9.5" strokeLinecap="round" />
          </svg>
          <span>time</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="mode-words"
          onPointerDown={preventFocusSteal}
          onClick={() => onSelectMode("words")}
          aria-pressed={config.mode === "words"}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
            config.mode === "words"
              ? "text-accent font-medium"
              : "text-text-untyped hover:text-text-active"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M3 4.5H13M3 8H10.5M3 11.5H12" strokeLinecap="round" />
          </svg>
          <span>words</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="mode-quote"
          onPointerDown={preventFocusSteal}
          onClick={() => onSelectMode("quote")}
          aria-pressed={config.mode === "quote"}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
            config.mode === "quote"
              ? "text-accent font-medium"
              : "text-text-untyped hover:text-text-active"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path
              d="M4.25 6.5h2.5v3h-2.5v-3Zm0 0c0-1.6.9-2.75 2.25-3.25M9.5 6.5H12v3H9.5v-3Zm0 0c0-1.6.9-2.75 2.25-3.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>quote</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="mode-custom"
          onPointerDown={preventFocusSteal}
          onClick={onOpenCustomModal}
          aria-pressed={config.mode === "custom"}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
            config.mode === "custom"
              ? "text-accent font-medium"
              : "text-text-untyped hover:text-text-active"
          }`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path
              d="M11.75 2.75 13.25 4.25 6 11.5H4.5V10l7.25-7.25ZM3 13.25h10"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>custom</span>
        </button>
      </div>

      <span aria-hidden="true" className="mx-1 h-4 w-px bg-theme-border" />

      {/* Sub-options for active mode */}
      {config.mode === "time" && (
        <div className="flex items-center gap-0.5" role="group" aria-label="Timed durations">
          {TIMED_OPTIONS.map((seconds) => {
            const active = config.timeSeconds === seconds;
            return (
              <button
                key={seconds}
                type="button"
                tabIndex={-1}
                onPointerDown={preventFocusSteal}
                onClick={() => onSelectTime(seconds)}
                aria-pressed={active}
                className={`rounded-md px-2 py-1 transition-colors cursor-pointer tabular-nums ${
                  active
                    ? "bg-bg-card-alt text-accent font-medium"
                    : "text-text-untyped hover:text-text-active"
                }`}
              >
                {seconds}s
              </button>
            );
          })}
        </div>
      )}

      {config.mode === "words" && (
        <div className="flex items-center gap-0.5" role="group" aria-label="Word counts">
          {WORD_COUNT_OPTIONS.map((count) => {
            const active = config.wordCount === count;
            return (
              <button
                key={count}
                type="button"
                tabIndex={-1}
                onPointerDown={preventFocusSteal}
                onClick={() => onSelectWordCount(count)}
                aria-pressed={active}
                className={`rounded-md px-2 py-1 transition-colors cursor-pointer tabular-nums ${
                  active
                    ? "bg-bg-card-alt text-accent font-medium"
                    : "text-text-untyped hover:text-text-active"
                }`}
              >
                {count}
              </button>
            );
          })}
        </div>
      )}

      {config.mode === "quote" && (
        <div className="flex items-center gap-0.5" role="group" aria-label="Quote length">
          {QUOTE_LENGTH_OPTIONS.map((length) => {
            const active = config.quoteLength === length;
            return (
              <button
                key={length}
                type="button"
                tabIndex={-1}
                onPointerDown={preventFocusSteal}
                onClick={() => onSelectQuoteLength(length)}
                aria-pressed={active}
                className={`rounded-md px-2 py-1 transition-colors cursor-pointer ${
                  active
                    ? "bg-bg-card-alt text-accent font-medium"
                    : "text-text-untyped hover:text-text-active"
                }`}
              >
                {length}
              </button>
            );
          })}
          <button
            type="button"
            tabIndex={-1}
            data-testid="browse-quotes-button"
            onPointerDown={preventFocusSteal}
            onClick={onOpenQuoteBrowser}
            className="ml-1 rounded-md border border-theme-border bg-bg-card-alt/60 px-2 py-1 text-text-untyped transition-colors hover:border-accent/50 hover:text-accent cursor-pointer"
          >
            browse
          </button>
        </div>
      )}

      {config.mode === "custom" && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="edit-custom-text"
          onPointerDown={preventFocusSteal}
          onClick={onOpenCustomModal}
          className="rounded-md bg-bg-card-alt px-2.5 py-1 text-accent font-medium transition-opacity hover:opacity-85 cursor-pointer"
        >
          edit text
        </button>
      )}
    </nav>
  );
});
