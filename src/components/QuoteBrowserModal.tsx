"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  QUOTE_LENGTH_OPTIONS,
  QUOTE_TOPIC_OPTIONS,
  type QuoteLengthFilter,
  type QuoteTopicFilter,
} from "@/lib/test-config-meta";
import {
  filterQuotes,
  getQuoteTopic,
  quoteToWords,
  type QuoteEntry,
} from "@/lib/quotes";

interface QuoteBrowserModalProps {
  isOpen: boolean;
  activeQuoteId: string | null;
  initialLengthFilter: QuoteLengthFilter;
  onSelectQuote: (quote: QuoteEntry) => void;
  onClose: () => void;
}

export function QuoteBrowserModal({
  isOpen,
  activeQuoteId,
  initialLengthFilter,
  onSelectQuote,
  onClose,
}: QuoteBrowserModalProps) {
  const [lengthFilter, setLengthFilter] =
    useState<QuoteLengthFilter>(initialLengthFilter);
  const [topicFilter, setTopicFilter] = useState<QuoteTopicFilter>("all");
  const [query, setQuery] = useState<string>("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      setLengthFilter(initialLengthFilter);
      searchRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initialLengthFilter, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose]);

  const matches = useMemo(
    () =>
      filterQuotes({
        length: lengthFilter,
        topic: topicFilter,
        query,
      }),
    [lengthFilter, query, topicFilter]
  );

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-browser-title"
      data-testid="quote-browser-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-theme-border bg-bg-card p-5 shadow-2xl transition-colors duration-200 sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-theme-border pb-4">
          <div>
            <h2
              id="quote-browser-title"
              className="font-mono text-base font-bold text-text-active"
            >
              quote library
            </h2>
            <p className="mt-1 font-mono text-xs text-text-untyped">
              pick any quote or filter by length, topic, and author
            </p>
          </div>
          <button
            type="button"
            data-testid="close-quote-browser"
            onClick={onClose}
            aria-label="Close quote browser"
            className="rounded-lg border border-theme-border bg-bg-card-alt px-2.5 py-1 font-mono text-xs text-text-untyped transition-colors hover:border-accent/50 hover:text-text-active cursor-pointer"
          >
            esc
          </button>
        </div>

        {/* Filter Controls */}
        <div className="mt-4 flex flex-col gap-3">
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by author or text..."
            data-testid="quote-search-input"
            className="w-full rounded-xl border border-theme-border bg-bg-card-alt px-3.5 py-2 font-mono text-xs text-text-active placeholder:text-text-untyped/70 focus:border-accent focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by quote length">
              {QUOTE_LENGTH_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setLengthFilter(opt)}
                  aria-pressed={lengthFilter === opt}
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                    lengthFilter === opt
                      ? "bg-accent text-bg-main font-semibold"
                      : "border border-theme-border bg-bg-card-alt text-text-untyped hover:text-text-active"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by quote topic">
              {QUOTE_TOPIC_OPTIONS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  data-testid={`quote-topic-${topic}`}
                  onClick={() => setTopicFilter(topic)}
                  aria-pressed={topicFilter === topic}
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                    topicFilter === topic
                      ? "bg-bg-card-alt text-accent ring-1 ring-accent/50 font-semibold"
                      : "text-text-untyped hover:bg-bg-card-alt hover:text-text-active"
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Scrollable Quote Cards */}
        <div className="mt-4 flex flex-1 flex-col gap-2 overflow-y-auto pr-1">
          {matches.length === 0 ? (
            <p className="py-10 text-center font-mono text-xs text-text-untyped">
              No quotes match your current filters.
            </p>
          ) : (
            matches.map((quote) => {
              const isCurrent = quote.id === activeQuoteId;
              const wordLen = quoteToWords(quote).length;
              const topic = getQuoteTopic(quote);

              return (
                <button
                  key={quote.id}
                  type="button"
                  data-testid={`quote-option-${quote.id}`}
                  onClick={() => onSelectQuote(quote)}
                  className={`flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    isCurrent
                      ? "border-accent bg-accent/10"
                      : "border-theme-border bg-bg-card-alt/45 hover:border-accent/55 hover:bg-bg-card-alt"
                  }`}
                >
                  <p className="font-mono text-xs leading-relaxed text-text-active">
                    &ldquo;{quote.text}&rdquo;
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-text-untyped">
                    <span className="text-secondary">— {quote.author}</span>
                    <span className="flex items-center gap-2">
                      <span>{topic}</span>
                      <span>·</span>
                      <span>
                        {quote.length} ({wordLen}w)
                      </span>
                      {isCurrent && (
                        <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                          active
                        </span>
                      )}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
