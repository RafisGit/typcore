"use client";

import { useEffect, useRef, useState } from "react";
import { parseCustomText } from "@/lib/words";

interface CustomTextModalProps {
  isOpen: boolean;
  initialText: string;
  onClose: () => void;
  onApply: (text: string) => void;
}

const SAMPLE_CODE_SNIPPET = `function debounce(fn, delay) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}`;

export function CustomTextModal({
  isOpen,
  initialText,
  onClose,
  onApply,
}: CustomTextModalProps) {
  const [draft, setDraft] = useState<string>(initialText);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      setDraft(initialText);
      textareaRef.current?.focus();
      textareaRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, initialText]);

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

  if (!isOpen) return null;

  const words = parseCustomText(draft);
  const canApply = words.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canApply) return;
    onApply(draft);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-text-title"
      data-testid="custom-text-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h2
              id="custom-text-title"
              className="font-mono text-base font-semibold text-[var(--text-color)]"
            >
              custom text
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[var(--sub-color)]">
              paste any paragraph or code snippet to practice
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDraft(SAMPLE_CODE_SNIPPET)}
            className="rounded-lg bg-[var(--bg-color)] px-2.5 py-1.5 font-mono text-xs text-[var(--sub-color)] transition-colors hover:text-[var(--main-color)] cursor-pointer"
          >
            sample code
          </button>
        </div>

        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              if (canApply) onApply(draft);
            }
          }}
          rows={7}
          placeholder="Paste your text or code snippet here..."
          data-testid="custom-text-input"
          className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-color)] p-3.5 font-mono text-sm leading-relaxed text-[var(--text-color)] placeholder:text-[var(--sub-color)]/70 focus:border-[var(--main-color)] focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs text-[var(--sub-color)] tabular-nums">
            {words.length} {words.length === 1 ? "word" : "words"} ·{" "}
            {draft.trim().length} chars
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 font-mono text-xs text-[var(--sub-color)] transition-colors hover:bg-[var(--bg-color)] hover:text-[var(--text-color)] cursor-pointer"
            >
              cancel
            </button>
            <button
              type="submit"
              disabled={!canApply}
              data-testid="custom-text-submit"
              className="rounded-xl bg-[var(--main-color)] px-5 py-2 font-mono text-xs font-semibold text-[var(--bg-color)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              start practice
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
