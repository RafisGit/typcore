"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  LEADERBOARD_LANGUAGE_FILTERS,
  LEADERBOARD_TABS,
  formatLeaderboardLanguage,
  type LeaderboardLanguageFilter,
  type LeaderboardPayload,
  type LeaderboardTab,
} from "@/lib/leaderboard-meta";
import { useTheme } from "./ThemeProvider";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { UserAvatar } from "./UserAvatar";

interface LeaderboardsViewProps {
  initialData: LeaderboardPayload;
  isSignedIn: boolean;
  databaseConfigured: boolean;
  userBestWpm?: number;
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span
        data-testid="rank-badge-1"
        className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 font-mono text-xs font-bold text-accent ring-1 ring-accent/40"
      >
        ★ #1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span
        data-testid="rank-badge-2"
        className="inline-flex items-center gap-1 rounded-full bg-text-active/12 px-2.5 py-0.5 font-mono text-xs font-bold text-text-active ring-1 ring-text-active/25"
      >
        ◆ #2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span
        data-testid="rank-badge-3"
        className="inline-flex items-center gap-1 rounded-full bg-secondary/15 px-2.5 py-0.5 font-mono text-xs font-bold text-secondary ring-1 ring-secondary/40"
      >
        ▲ #3
      </span>
    );
  }

  return (
    <span className="font-mono text-xs text-text-untyped tabular-nums">
      #{rank}
    </span>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return iso;
  }
}

export function LeaderboardsView({
  initialData,
  isSignedIn,
  databaseConfigured,
  userBestWpm = 0,
}: LeaderboardsViewProps) {
  const [data, setData] = useState<LeaderboardPayload>(initialData);
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(initialData.tab);
  const [languageFilter, setLanguageFilter] =
    useState<LeaderboardLanguageFilter>(initialData.languageFilter ?? "all");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { syncAccountBestWpm } = useTheme();

  useEffect(() => {
    syncAccountBestWpm(userBestWpm);
  }, [syncAccountBestWpm, userBestWpm]);

  const fetchLeaderboardView = async (
    nextTab: LeaderboardTab,
    nextLang: LeaderboardLanguageFilter
  ) => {
    if (isLoading) return;
    setActiveTab(nextTab);
    setLanguageFilter(nextLang);
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const publicQuery = isSignedIn ? "" : "&public=1";
      const langQuery =
        nextLang !== "all" ? `&lang=${encodeURIComponent(nextLang)}` : "";
      const res = await fetch(
        `/api/leaderboards?tab=${encodeURIComponent(nextTab)}${langQuery}${publicQuery}`,
        isSignedIn ? { cache: "no-store" } : undefined
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const next = (await res.json()) as LeaderboardPayload;
      setData(next);
    } catch {
      setErrorMsg("Could not refresh leaderboard tab. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectTab = async (tab: LeaderboardTab) => {
    if (tab === activeTab || isLoading) return;
    await fetchLeaderboardView(tab, languageFilter);
  };

  const handleSelectLanguage = async (lang: LeaderboardLanguageFilter) => {
    if (lang === languageFilter || isLoading) return;
    await fetchLeaderboardView(activeTab, lang);
  };

  const activeMeta =
    LEADERBOARD_TABS.find((t) => t.id === activeTab) ?? LEADERBOARD_TABS[0];

  return (
    <div className="flex min-h-screen w-full flex-col justify-between px-4 py-6 sm:px-10 sm:py-8">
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
            href="/"
            className="rounded-lg border border-theme-border bg-bg-card px-3 py-1.5 text-text-active transition-colors hover:border-accent/50 hover:text-accent"
          >
            &larr; typing test
          </Link>
          <Link
            href="/learn"
            className="rounded-lg px-2.5 py-1.5 text-text-untyped transition-colors hover:bg-bg-card hover:text-accent"
          >
            learn
          </Link>
          <Link
            href="/profile"
            className="rounded-lg px-2.5 py-1.5 text-text-untyped transition-colors hover:bg-bg-card hover:text-text-active"
          >
            profile
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-mono text-2xl font-bold text-text-active">
              leaderboards
            </h1>
            <p className="mt-1 font-mono text-xs text-text-untyped">
              {activeMeta.description}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Leaderboard categories"
            className="inline-flex flex-wrap gap-1 rounded-xl border border-theme-border bg-bg-card p-1 font-mono text-xs"
          >
            {LEADERBOARD_TABS.map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`lb-tab-${tab.id}`}
                  onClick={() => void handleSelectTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                    selected
                      ? "bg-bg-card-alt text-accent font-semibold"
                      : "text-text-untyped hover:text-text-active"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filter leaderboards by language or code set"
            className="inline-flex flex-wrap gap-1 rounded-xl border border-theme-border bg-bg-card p-1 font-mono text-[11px]"
          >
            {LEADERBOARD_LANGUAGE_FILTERS.map((filter) => {
              const selected = filter.id === languageFilter;
              return (
                <button
                  key={filter.id}
                  type="button"
                  data-testid={`lb-lang-${filter.id}`}
                  aria-pressed={selected}
                  disabled={isLoading}
                  onClick={() => void handleSelectLanguage(filter.id)}
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer disabled:opacity-60 ${
                    selected
                      ? "bg-accent/15 text-accent font-semibold"
                      : "text-text-untyped hover:text-text-active"
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Logged-in user's current rank banner */}
        {isSignedIn ? (
          <div
            data-testid="lb-user-rank-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-theme-border bg-bg-card px-5 py-3.5 font-mono text-xs transition-colors duration-200"
          >
            {data.currentUserRank?.rank ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-text-untyped">your rank</span>
                <span className="rounded-md bg-accent/15 px-2.5 py-1 font-bold text-accent tabular-nums">
                  #{data.currentUserRank.rank}
                </span>
                <span className="text-text-active tabular-nums">
                  {data.currentUserRank.wpm} WPM ·{" "}
                  {data.currentUserRank.accuracy}% acc
                </span>
              </div>
            ) : (
              <span className="text-text-untyped">
                You have not posted a verified score in this category yet.
              </span>
            )}
            <span className="text-[11px] text-text-untyped">
              cache: {data.cacheSource}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-theme-border bg-bg-card/85 px-5 py-3.5 font-mono text-xs transition-colors duration-200">
            <span className="text-text-untyped">
              Sign in with GitHub or Google to compete and highlight your rank.
            </span>
            <Link
              href="/signin"
              className="font-medium text-accent hover:underline"
            >
              sign in &rarr;
            </Link>
          </div>
        )}

        {/* Leaderboard Table */}
        <section
          aria-label="Leaderboard rankings"
          className="rounded-2xl border border-theme-border bg-bg-card p-5 transition-colors duration-200 sm:p-6"
        >
          {!databaseConfigured ? (
            <div className="py-10 text-center font-mono text-xs text-text-untyped">
              PostgreSQL database is not configured yet. Set{" "}
              <code className="text-accent">DATABASE_URL</code> and
              run migrations to populate leaderboards.
            </div>
          ) : isLoading ? (
            <div className="flex flex-col gap-3 py-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 w-full animate-pulse rounded-lg bg-bg-card-alt"
                />
              ))}
            </div>
          ) : errorMsg ? (
            <p className="py-8 text-center font-mono text-xs text-error">
              {errorMsg}
            </p>
          ) : data.entries.length === 0 ? (
            <div className="py-12 text-center font-mono text-xs text-text-untyped">
              No verified scores recorded in {activeMeta.label} yet. Be the first!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table
                data-testid="leaderboard-table"
                className="w-full border-collapse text-left font-mono text-xs"
              >
                <thead>
                  <tr className="border-b border-theme-border text-text-untyped">
                    <th className="py-2.5 pr-4 font-normal">rank</th>
                    <th className="py-2.5 pr-4 font-normal">typist</th>
                    <th className="py-2.5 pr-4 font-normal">wpm</th>
                    <th className="py-2.5 pr-4 font-normal">raw</th>
                    <th className="py-2.5 pr-4 font-normal">acc</th>
                    <th className="py-2.5 pr-4 font-normal">consistency</th>
                    <th className="py-2.5 pr-4 font-normal">set</th>
                    <th className="py-2.5 font-normal text-right">date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme-border tabular-nums">
                  {data.entries.map((entry) => (
                    <tr
                      key={`${entry.userId}-${entry.rank}`}
                      data-testid={`lb-row-${entry.rank}`}
                      className={
                        entry.isCurrentUser
                          ? "bg-accent/12 font-medium"
                          : "hover:bg-bg-card-alt/60"
                      }
                    >
                      <td className="py-3 pr-4">
                        <RankBadge rank={entry.rank} />
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            src={entry.avatarUrl}
                            username={entry.username}
                            sizeClassName="h-6 w-6"
                            textSizeClassName="text-[11px]"
                          />
                          <span className="text-text-active">
                            {entry.username}
                          </span>
                          {entry.isCurrentUser && (
                            <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-bg-main">
                              you
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-sm font-bold text-accent">
                        {entry.wpm}
                      </td>
                      <td className="py-3 pr-4 text-text-active">
                        {entry.rawWpm}
                      </td>
                      <td className="py-3 pr-4 text-text-active">
                        {entry.accuracy}%
                      </td>
                      <td className="py-3 pr-4 text-text-active">
                        {entry.consistency}%
                      </td>
                      <td className="py-3 pr-4 text-text-untyped">
                        <span className="rounded-md border border-theme-border bg-bg-card-alt/60 px-2 py-0.5 text-[10px] text-text-active/85">
                          {formatLeaderboardLanguage(entry.language)}
                        </span>
                      </td>
                      <td className="py-3 text-right text-text-untyped">
                        {formatDate(entry.recordedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between font-mono text-xs text-text-untyped">
        <span>typcore leaderboards</span>
        <Link href="/" className="transition-colors hover:text-accent">
          typing test &rarr;
        </Link>
      </footer>
    </div>
  );
}
