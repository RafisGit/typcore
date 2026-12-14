"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import {
  formatWordLanguageDisplay,
  type ProfileDashboardData,
} from "@/lib/test-config-meta";
import { useTheme } from "./ThemeProvider";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { UserAvatar } from "./UserAvatar";

const ProfileChart = dynamic(
  () => import("./ProfileChart").then((mod) => mod.ProfileChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[266px] w-full animate-pulse rounded-xl bg-bg-card-alt/50" />
    ),
  }
);

interface ProfileDashboardProps {
  initialData: ProfileDashboardData;
}

function formatModeCell(
  mode: string,
  modeValue: string,
  language?: string
): string {
  const base =
    mode === "time"
      ? `time ${modeValue}s`
      : mode === "words"
        ? `words ${modeValue}`
        : mode === "quote"
          ? `quote (${modeValue})`
          : "custom";

  if (
    !language ||
    language === "english_200" ||
    language === "quote" ||
    language === "custom"
  ) {
    return base;
  }

  return `${base} · ${formatWordLanguageDisplay(language)}`;
}

function formatDateCell(iso: string): string {
  try {
    return `${new Date(iso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    })} UTC`;
  } catch {
    return iso;
  }
}

export function ProfileDashboard({ initialData }: ProfileDashboardProps) {
  const [data, setData] = useState<ProfileDashboardData>(initialData);
  const [isLoadingPage, setIsLoadingPage] = useState<boolean>(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const { syncAccountBestWpm } = useTheme();

  useEffect(() => {
    syncAccountBestWpm(data.stats.bestOverallWpm);
  }, [data.stats.bestOverallWpm, syncAccountBestWpm]);

  const loadPage = async (targetPage: number) => {
    if (
      targetPage < 1 ||
      targetPage > data.recentHistory.totalPages ||
      isLoadingPage
    ) {
      return;
    }

    setIsLoadingPage(true);
    setPageError(null);
    try {
      const res = await fetch(
        `/api/profile?page=${targetPage}&pageSize=${data.recentHistory.pageSize}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const next: ProfileDashboardData = await res.json();
      setData(next);
    } catch {
      setPageError("Unable to load that history page. Please try again.");
    } finally {
      setIsLoadingPage(false);
    }
  };

  const joinedLabel = new Date(data.user.createdAt).toLocaleDateString(
    "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }
  );

  return (
    <div className="flex min-h-screen w-full flex-col justify-between px-4 py-6 sm:px-10 sm:py-8">
      {/* Header */}
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Link
          href="/"
          className="flex items-center gap-2.5 select-none transition-opacity hover:opacity-85"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-6 w-6 text-accent"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
            <path
              d="M6.5 10h1.5M10.5 10h1.5M14.5 10h3M7 14h10"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-mono text-xl font-bold tracking-tight text-text-active">
            typcore
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs sm:gap-3">
          <ThemeSwitcher placement="header" />
          <Link
            href="/learn"
            className="rounded-lg px-2.5 py-1.5 text-text-untyped transition-colors hover:bg-bg-card hover:text-accent"
          >
            learn
          </Link>
          <Link
            href="/leaderboards"
            className="rounded-lg px-2.5 py-1.5 text-text-untyped transition-colors hover:bg-bg-card hover:text-accent"
          >
            leaderboards
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-theme-border bg-bg-card px-3 py-1.5 text-text-active transition-colors hover:border-accent/50 hover:text-accent"
          >
            &larr; typing test
          </Link>
          <button
            type="button"
            onClick={() => void signOut({ redirectTo: "/" })}
            className="rounded-lg px-2.5 py-1.5 text-text-untyped transition-colors hover:bg-bg-card hover:text-text-active cursor-pointer"
          >
            sign out
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 py-8">
        {/* User Identity + Aggregate Stats */}
        <section
          aria-label="User overview"
          className="grid grid-cols-1 gap-6 rounded-2xl border border-theme-border bg-bg-card p-6 transition-colors duration-200 sm:grid-cols-[auto_1fr] sm:items-center sm:p-8"
        >
          <div className="flex items-center gap-4">
            <UserAvatar
              src={data.user.avatarUrl}
              username={data.user.username}
              sizeClassName="h-16 w-16 rounded-2xl"
              textSizeClassName="text-2xl"
              ringClassName="ring-2 ring-accent/50"
            />

            <div>
              <h1
                data-testid="profile-username"
                className="font-mono text-xl font-bold text-text-active"
              >
                {data.user.username}
              </h1>
              <p className="mt-0.5 font-mono text-xs text-text-untyped">
                joined {joinedLabel}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 border-t border-theme-border pt-5 sm:grid-cols-5 sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0">
            <div>
              <p className="font-mono text-xs text-text-untyped">
                tests completed
              </p>
              <p
                data-testid="profile-total-tests"
                className="mt-1 font-mono text-2xl font-bold text-text-active tabular-nums"
              >
                {data.stats.totalTests}
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-text-untyped">
                avg wpm
              </p>
              <p
                data-testid="profile-avg-wpm"
                className="mt-1 font-mono text-2xl font-bold text-accent tabular-nums"
              >
                {data.stats.averageWpm}
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-text-untyped">
                best wpm
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-text-active tabular-nums">
                {data.stats.bestOverallWpm}
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-text-untyped">
                avg accuracy
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-text-active tabular-nums">
                {data.stats.averageAccuracy}%
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-text-untyped">
                avg consistency
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-text-active tabular-nums">
                {data.stats.averageConsistency}%
              </p>
            </div>
          </div>
        </section>

        {/* Personal Bests Grid (15s, 30s, 60s, 10w, 25w, 50w) */}
        <section aria-label="Personal bests">
          <h2 className="mb-3 font-mono text-xs uppercase tracking-wider text-text-untyped">
            personal bests
          </h2>
          <div
            data-testid="profile-pb-grid"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
          >
            {data.personalBestsGrid.map((slot) => (
              <div
                key={slot.key}
                data-testid={`pb-card-${slot.key}`}
                className="flex flex-col justify-between rounded-xl border border-theme-border bg-bg-card p-4 transition-colors duration-200"
              >
                <span className="font-mono text-xs text-text-untyped">
                  {slot.label}
                </span>
                <div className="mt-2 font-mono text-3xl font-bold text-accent tabular-nums">
                  {slot.bestWpm !== null ? slot.bestWpm : "—"}
                </div>
                <div className="mt-1 font-mono text-[11px] text-text-untyped tabular-nums">
                  {slot.accuracy !== null ? `${slot.accuracy}% acc` : "no runs"}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Historical WPM Progression Chart */}
        <section
          aria-label="WPM progression chart"
          className="rounded-2xl border border-theme-border bg-bg-card p-5 transition-colors duration-200 sm:p-6"
        >
          <ProfileChart points={data.historyProgression} />
        </section>

        {/* Paginated Test History Table */}
        <section
          aria-label="Recent test history"
          className="rounded-2xl border border-theme-border bg-bg-card p-5 transition-colors duration-200 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-mono text-xs uppercase tracking-wider text-text-untyped">
              test history
            </h2>
            <span className="font-mono text-xs text-text-untyped tabular-nums">
              {data.recentHistory.totalCount} total
            </span>
          </div>

          {data.recentHistory.items.length === 0 ? (
            <p className="py-8 text-center font-mono text-xs text-text-untyped">
              No saved tests yet. Complete a typing test to record your first run.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table
                data-testid="profile-history-table"
                className="w-full border-collapse text-left font-mono text-xs"
              >
                <thead>
                  <tr className="border-b border-theme-border text-text-untyped">
                    <th className="py-2.5 pr-4 font-normal">mode</th>
                    <th className="py-2.5 pr-4 font-normal">wpm</th>
                    <th className="py-2.5 pr-4 font-normal">raw</th>
                    <th className="py-2.5 pr-4 font-normal">acc</th>
                    <th className="py-2.5 pr-4 font-normal">consistency</th>
                    <th className="py-2.5 pr-4 font-normal">chars</th>
                    <th className="py-2.5 font-normal text-right">date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme-border tabular-nums">
                  {data.recentHistory.items.map((item) => (
                    <tr key={item.id} className="hover:bg-bg-card-alt/60">
                      <td className="py-3 pr-4 text-text-active">
                        {formatModeCell(item.mode, item.modeValue, item.language)}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-accent">
                        {item.wpm}
                      </td>
                      <td className="py-3 pr-4 text-text-active">
                        {item.rawWpm}
                      </td>
                      <td className="py-3 pr-4 text-text-active">
                        {item.accuracy}%
                      </td>
                      <td className="py-3 pr-4 text-text-active">
                        {item.consistency}%
                      </td>
                      <td className="py-3 pr-4 text-text-untyped">
                        {item.charStats.correct}/{item.charStats.incorrect}/
                        {item.charStats.extra}/{item.charStats.missed}
                      </td>
                      <td className="py-3 text-right text-text-untyped">
                        {formatDateCell(item.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pageError && (
            <p className="mt-3 font-mono text-xs text-error">
              {pageError}
            </p>
          )}

          {data.recentHistory.totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between border-t border-theme-border pt-4 font-mono text-xs">
              <button
                type="button"
                disabled={data.recentHistory.page <= 1 || isLoadingPage}
                onClick={() => void loadPage(data.recentHistory.page - 1)}
                className="rounded-lg border border-theme-border bg-bg-card-alt px-3 py-1.5 text-text-active transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                &larr; prev
              </button>

              <span className="text-text-untyped tabular-nums">
                {isLoadingPage
                  ? "loading..."
                  : `page ${data.recentHistory.page} of ${data.recentHistory.totalPages}`}
              </span>

              <button
                type="button"
                disabled={
                  data.recentHistory.page >= data.recentHistory.totalPages ||
                  isLoadingPage
                }
                onClick={() => void loadPage(data.recentHistory.page + 1)}
                className="rounded-lg border border-theme-border bg-bg-card-alt px-3 py-1.5 text-text-active transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                next &rarr;
              </button>
            </div>
          )}
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between font-mono text-xs text-text-untyped">
        <span>typcore profile</span>
        <Link href="/leaderboards" className="transition-colors hover:text-accent">
          leaderboards &rarr;
        </Link>
      </footer>
    </div>
  );
}
