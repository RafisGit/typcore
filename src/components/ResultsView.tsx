"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthUserSummary, ConfiguredOAuthProviders } from "@/auth";
import { renderResultShareCardBlob } from "@/lib/share-card";
import type { TestResult } from "@/lib/typing-engine";
import { OAuthButtons } from "./AuthButtons";
import { ResultsChart } from "./ResultsChart";

export interface ResultSaveStatus {
  status: "idle" | "saving" | "saved" | "error";
  isNewPersonalBest?: boolean;
  previousBestWpm?: number | null;
  errorMessage?: string;
}

interface ResultsViewProps {
  result: TestResult;
  onNextTest: () => void;
  sessionUser: AuthUserSummary | null;
  oauthProviders: ConfiguredOAuthProviders;
  saveStatus: ResultSaveStatus;
  onBeforeGuestOAuth: () => Promise<void> | void;
  onRetrySave: () => void;
}

function formatModeLabel(result: TestResult): string {
  const { config } = result;
  if (config.mode === "time") return `time ${config.timeSeconds}s`;
  if (config.mode === "words") return `words ${config.wordCount}`;
  if (config.mode === "quote") return `quote (${config.quoteLength})`;
  return "custom text";
}

function formatSubtitle(result: TestResult): string {
  const { config } = result;
  if (config.mode === "quote" && result.quoteAuthor) {
    return `${result.quoteAuthor} · ${result.elapsedSeconds.toFixed(1)}s`;
  }
  if (config.mode === "custom") {
    return `custom · ${result.elapsedSeconds.toFixed(1)}s`;
  }
  const mods: string[] = ["english 200"];
  if (config.punctuation) mods.push("punct");
  if (config.numbers) mods.push("num");
  return `${mods.join(" + ")} · ${result.elapsedSeconds.toFixed(1)}s`;
}

export function ResultsView({
  result,
  onNextTest,
  sessionUser,
  oauthProviders,
  saveStatus,
  onBeforeGuestOAuth,
  onRetrySave,
}: ResultsViewProps) {
  const modeLabel = formatModeLabel(result);
  const subtitle = formatSubtitle(result);
  const { correct, incorrect, extra, missed } = result.characters;

  const [shareState, setShareState] = useState<
    "idle" | "busy" | "copied" | "downloaded" | "error"
  >("idle");
  const [shareNote, setShareNote] = useState<string | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  const scheduleShareReset = useCallback(() => {
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      setShareState("idle");
      setShareNote(null);
      shareTimerRef.current = null;
    }, 3200);
  }, []);

  const triggerPngDownload = useCallback(
    (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `typcore-${result.netWpm}wpm-${result.config.mode}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [result.config.mode, result.netWpm]
  );

  const handleCopyShareCard = useCallback(async () => {
    setShareState("busy");
    setShareNote(null);
    try {
      const blob = await renderResultShareCardBlob(result);
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === "function" &&
        typeof ClipboardItem !== "undefined"
      ) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": blob }),
          ]);
          setShareState("copied");
          setShareNote("share card copied to clipboard");
          scheduleShareReset();
          return;
        } catch {
          // Fallback to PNG download when clipboard image write is blocked.
        }
      }
      triggerPngDownload(blob);
      setShareState("downloaded");
      setShareNote("clipboard blocked — downloaded png");
      scheduleShareReset();
    } catch {
      setShareState("error");
      setShareNote("could not generate share card");
      scheduleShareReset();
    }
  }, [result, scheduleShareReset, triggerPngDownload]);

  const handleDownloadShareCard = useCallback(async () => {
    setShareState("busy");
    setShareNote(null);
    try {
      const blob = await renderResultShareCardBlob(result);
      triggerPngDownload(blob);
      setShareState("downloaded");
      setShareNote("downloaded png share card");
      scheduleShareReset();
    } catch {
      setShareState("error");
      setShareNote("could not generate share card");
      scheduleShareReset();
    }
  }, [result, scheduleShareReset, triggerPngDownload]);

  return (
    <section
      aria-label="Typing test results"
      className="mx-auto flex w-full max-w-5xl flex-col gap-7 py-4"
    >
      <div className="flex flex-col gap-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)]/85 p-6 sm:p-9">
        {/* Top metrics + telemetry chart grid */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[190px_1fr] lg:items-center lg:gap-10">
          {/* Primary hero metrics */}
          <div className="flex flex-row flex-wrap gap-8 lg:flex-col lg:gap-6">
            <div>
              <p className="font-mono text-sm lowercase tracking-wide text-[var(--sub-color)]">
                wpm
              </p>
              <p
                data-testid="result-net-wpm"
                className="font-mono text-5xl font-bold leading-none tracking-tight text-[var(--main-color)] tabular-nums sm:text-6xl"
              >
                {result.netWpm}
              </p>
            </div>

            <div>
              <p className="font-mono text-sm lowercase tracking-wide text-[var(--sub-color)]">
                acc
              </p>
              <p
                data-testid="result-accuracy"
                className="font-mono text-5xl font-bold leading-none tracking-tight text-[var(--main-color)] tabular-nums sm:text-6xl"
              >
                {result.accuracy}%
              </p>
            </div>
          </div>

          {/* Interactive Recharts analytics chart */}
          <div className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-color)]/45 p-4">
            <ResultsChart telemetry={result.telemetry} />
          </div>
        </div>

        {/* Secondary stats row */}
        <div className="grid grid-cols-2 gap-x-8 gap-y-6 border-t border-[var(--border-subtle)] pt-6 sm:grid-cols-4">
          <div>
            <p className="font-mono text-xs lowercase tracking-wide text-[var(--sub-color)]">
              raw
            </p>
            <p
              data-testid="result-raw-wpm"
              className="mt-1 font-mono text-3xl font-semibold text-[var(--text-color)] tabular-nums"
            >
              {result.rawWpm}
            </p>
          </div>

          <div>
            <p className="font-mono text-xs lowercase tracking-wide text-[var(--sub-color)]">
              consistency
            </p>
            <p
              data-testid="result-consistency"
              className="mt-1 font-mono text-3xl font-semibold text-[var(--text-color)] tabular-nums"
            >
              {result.consistency}%
            </p>
          </div>

          <div>
            <p className="font-mono text-xs lowercase tracking-wide text-[var(--sub-color)]">
              characters
            </p>
            <div
              data-testid="result-characters"
              className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-mono text-xl font-semibold tabular-nums sm:text-2xl"
            >
              <span className="text-[var(--text-color)]" title="correct">
                {correct}
              </span>
              <span className="text-[var(--sub-color)]">/</span>
              <span className="text-[var(--error-color)]" title="incorrect">
                {incorrect}
              </span>
              <span className="text-[var(--sub-color)]">/</span>
              <span className="text-[var(--error-extra-color)]" title="extra">
                {extra}
              </span>
              <span className="text-[var(--sub-color)]">/</span>
              <span className="text-[var(--sub-color)]" title="missed">
                {missed}
              </span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-[var(--sub-color)]">
              correct / incorrect / extra / missed
            </p>
          </div>

          <div>
            <p className="font-mono text-xs lowercase tracking-wide text-[var(--sub-color)]">
              test type
            </p>
            <p className="mt-1 font-mono text-lg font-medium text-[var(--text-color)]">
              {modeLabel}
            </p>
            <p
              data-testid="result-subtitle"
              className="mt-0.5 font-mono text-xs text-[var(--sub-color)] tabular-nums"
            >
              {subtitle}
            </p>
          </div>
        </div>

        {/* Dedicated quote attribution banner when completing Quote mode */}
        {result.config.mode === "quote" && result.quoteAuthor && (
          <div
            data-testid="result-quote-attribution"
            className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4 font-mono text-xs text-[var(--sub-color)]"
          >
            <span>quote attribution</span>
            <span className="text-sm font-medium text-[var(--text-color)]">
              — {result.quoteAuthor}
            </span>
          </div>
        )}

        {/* Authenticated save confirmation OR guest sign-in prompt */}
        {sessionUser ? (
          <div
            data-testid="results-save-status"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 font-mono text-xs"
          >
            <div className="flex items-center gap-2.5">
              {saveStatus.status === "saving" && (
                <span className="text-[var(--sub-color)]">
                  saving score to your profile...
                </span>
              )}
              {saveStatus.status === "saved" && (
                <>
                  {saveStatus.isNewPersonalBest ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--main-color)]/15 px-3 py-1 font-semibold text-[var(--main-color)]">
                      ★ new personal best!
                    </span>
                  ) : (
                    <span className="text-[var(--text-color)]">
                      score saved to profile
                    </span>
                  )}
                </>
              )}
              {saveStatus.status === "error" && (
                <div className="flex items-center gap-3">
                  <span className="text-[var(--error-color)]">
                    {saveStatus.errorMessage ?? "Could not save score."}
                  </span>
                  <button
                    type="button"
                    onClick={onRetrySave}
                    className="rounded-md bg-[var(--bg-color)] px-2.5 py-1 text-[var(--text-color)] hover:text-[var(--main-color)] cursor-pointer"
                  >
                    retry
                  </button>
                </div>
              )}
            </div>

            <Link
              href="/profile"
              className="text-[var(--sub-color)] transition-colors hover:text-[var(--main-color)]"
            >
              view profile &rarr;
            </Link>
          </div>
        ) : (
          <div
            data-testid="results-guest-save-prompt"
            className="flex flex-col justify-between gap-4 border-t border-[var(--border-subtle)] pt-5 sm:flex-row sm:items-center"
          >
            <div>
              <p className="font-mono text-sm font-medium text-[var(--text-color)]">
                sign in to save this score ({result.netWpm} WPM)
              </p>
              <p className="mt-0.5 font-mono text-xs text-[var(--sub-color)]">
                Track personal bests across every mode and view your WPM history on /profile.
              </p>
            </div>
            <OAuthButtons
              providers={oauthProviders}
              redirectTo="/?savePending=1"
              onBeforeRedirect={onBeforeGuestOAuth}
              compact
            />
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onNextTest}
            className="inline-flex items-center gap-2.5 rounded-xl bg-[var(--sub-alt-color)] px-6 py-3 font-mono text-sm font-medium text-[var(--text-color)] ring-1 ring-[var(--border-subtle)] transition-all hover:bg-[var(--main-color)] hover:text-[var(--bg-color)] hover:ring-[var(--main-color)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--main-color)] cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <path
                d="M3 8h9.5M9 4.5 12.5 8 9 11.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Next Test</span>
          </button>
          <button
            type="button"
            data-testid="share-result-button"
            disabled={shareState === "busy"}
            onClick={() => void handleCopyShareCard()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--sub-alt-color)] px-4 py-3 font-mono text-xs font-medium text-[var(--text-color)] ring-1 ring-[var(--border-subtle)] transition-all hover:text-[var(--main-color)] hover:ring-[var(--main-color)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--main-color)] disabled:opacity-60 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="h-3.5 w-3.5"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <rect x="2.25" y="2.75" width="11.5" height="9.5" rx="1.75" />
              <path d="M5 9.5 7.25 7.25 9 9l2-2 2.25 2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>
              {shareState === "copied"
                ? "Copied Card"
                : shareState === "busy"
                ? "Rendering..."
                : "Copy Share Card"}
            </span>
          </button>
          <button
            type="button"
            data-testid="download-result-card"
            disabled={shareState === "busy"}
            onClick={() => void handleDownloadShareCard()}
            title="Download PNG Share Card"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--sub-alt-color)] px-3.5 py-3 font-mono text-xs text-[var(--sub-color)] ring-1 ring-[var(--border-subtle)] transition-all hover:text-[var(--text-color)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--main-color)] disabled:opacity-60 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="h-3.5 w-3.5"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M8 2.5v7.25M5.25 7.25 8 10l2.75-2.75M3 12.75h10" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>PNG</span>
          </button>
        </div>
        {shareNote && (
          <p
            data-testid="share-result-status"
            className={`font-mono text-xs ${
              shareState === "error"
                ? "text-[var(--error-color)]"
                : "text-[var(--main-color)]"
            }`}
          >
            {shareNote}
          </p>
        )}
        <p className="font-mono text-xs text-[var(--sub-color)]">
          press{" "}
          <kbd className="rounded bg-[var(--sub-alt-color)] px-1.5 py-0.5 text-[var(--text-color)]/80">
            tab
          </kbd>{" "}
          or{" "}
          <kbd className="rounded bg-[var(--sub-alt-color)] px-1.5 py-0.5 text-[var(--text-color)]/80">
            esc
          </kbd>{" "}
          for next test
        </p>
      </div>
    </section>
  );
}
