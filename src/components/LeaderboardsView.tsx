"use client";

import Link from "next/link";
import { useState } from "react";
import {
  LEADERBOARD_TABS,
  type LeaderboardPayload,
  type LeaderboardTab,
} from "@/lib/leaderboards-service";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { UserAvatar } from "./UserAvatar";

interface LeaderboardsViewProps {
  initialData: LeaderboardPayload;
  isSignedIn: boolean;
  databaseConfigured: boolean;
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span
        data-testid="rank-badge-1"
        className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300 ring-1 ring-amber-400/40"
      >
        ★ #1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span
        data-testid="rank-badge-2"
        className="inline-flex items-center gap-1 rounded-full bg-slate-300/20 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-200 ring-1 ring-slate-300/40"
      >
        ◆ #2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span
        data-testid="rank-badge-3"
        className="inline-flex items-center gap-1 rounded-full bg-orange-400/20 px-2.5 py-0.5 font-mono text-xs font-bold text-orange-300 ring-1 ring-orange-400/40"
      >
        ▲ #3
      </span>
    );
  }

  return (
    <span className="font-mono text-xs text-[var(--sub-color)] tabular-nums">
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
}: LeaderboardsViewProps) {
  const [data, setData] = useState<LeaderboardPayload>(initialData);
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(initialData.tab);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectTab = async (tab: LeaderboardTab) => {
    if (tab === activeTab || isLoading) return;
    setActiveTab(tab);
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/leaderboards?tab=${encodeURIComponent(tab)}`, {
        cache: "no-store",
      });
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
            className="h-6 w-6 text-[var(--main-color)]"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
            <path
              d="M6.5 10h1.5M10.5 10h1.5M14.5 10h3M7 14h10"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-mono text-xl font-bold tracking-tight text-[var(--text-color)]">
            typcore
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          <Link
            href="/"
            className="rounded-lg bg-[var(--sub-alt-color)] px-3 py-1.5 text-[var(--text-color)] ring-1 ring-[var(--border-subtle)] transition-colors hover:text-[var(--main-color)]"
          >
            &larr; typing test
          </Link>
          <Link
            href="/profile"
            className="rounded-lg px-2.5 py-1.5 text-[var(--sub-color)] transition-colors hover:bg-[var(--sub-alt-color)] hover:text-[var(--text-color)]"
          >
            profile
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-mono text-2xl font-bold text-[var(--text-color)]">
              leaderboards
            </h1>
            <p className="mt-1 font-mono text-xs text-[var(--sub-color)]">
              {activeMeta.description}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Leaderboard categories"
            className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-1 font-mono text-xs"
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
                      ? "bg-[var(--bg-color)] text-[var(--main-color)] font-semibold"
                      : "text-[var(--sub-color)] hover:text-[var(--text-color)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Logged-in user's current rank banner */}
        {isSignedIn ? (
          <div
            data-testid="lb-user-rank-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)]/85 px-5 py-3.5 font-mono text-xs"
          >
            {data.currentUserRank?.rank ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[var(--sub-color)]">your rank</span>
                <span className="rounded-md bg-[var(--main-color)]/15 px-2.5 py-1 font-bold text-[var(--main-color)] tabular-nums">
                  #{data.currentUserRank.rank}
                </span>
                <span className="text-[var(--text-color)] tabular-nums">
                  {data.currentUserRank.wpm} WPM ·{" "}
                  {data.currentUserRank.accuracy}% acc
                </span>
              </div>
            ) : (
              <span className="text-[var(--sub-color)]">
                You have not posted a verified score in this category yet.
              </span>
            )}
            <span className="text-[11px] text-[var(--sub-color)]">
              cache: {data.cacheSource}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)]/70 px-5 py-3.5 font-mono text-xs">
            <span className="text-[var(--sub-color)]">
              Sign in with GitHub or Google to compete and highlight your rank.
            </span>
            <Link
              href="/signin"
              className="font-medium text-[var(--main-color)] hover:underline"
            >
              sign in &rarr;
            </Link>
          </div>
        )}

        {/* Leaderboard Table */}
        <section
          aria-label="Leaderboard rankings"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)]/85 p-5 sm:p-6"
        >
          {!databaseConfigured ? (
            <div className="py-10 text-center font-mono text-xs text-[var(--sub-color)]">
              PostgreSQL database is not configured yet. Set{" "}
              <code className="text-[var(--main-color)]">DATABASE_URL</code> and
              run migrations to populate leaderboards.
            </div>
          ) : isLoading ? (
            <div className="flex flex-col gap-3 py-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 w-full animate-pulse rounded-lg bg-[var(--bg-color)]/60"
                />
              ))}
            </div>
          ) : errorMsg ? (
            <p className="py-8 text-center font-mono text-xs text-[var(--error-color)]">
              {errorMsg}
            </p>
          ) : data.entries.length === 0 ? (
            <div className="py-12 text-center font-mono text-xs text-[var(--sub-color)]">
              No verified scores recorded in {activeMeta.label} yet. Be the first!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table
                data-testid="leaderboard-table"
                className="w-full border-collapse text-left font-mono text-xs"
              >
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--sub-color)]">
                    <th className="py-2.5 pr-4 font-normal">rank</th>
                    <th className="py-2.5 pr-4 font-normal">typist</th>
                    <th className="py-2.5 pr-4 font-normal">wpm</th>
                    <th className="py-2.5 pr-4 font-normal">raw</th>
                    <th className="py-2.5 pr-4 font-normal">acc</th>
                    <th className="py-2.5 pr-4 font-normal">consistency</th>
                    <th className="py-2.5 font-normal text-right">date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {data.entries.map((entry) => (
                    <tr
                      key={`${entry.userId}-${entry.rank}`}
                      data-testid={`lb-row-${entry.rank}`}
                      className={
                        entry.isCurrentUser
                          ? "bg-[var(--main-color)]/12 font-medium"
                          : "hover:bg-[var(--bg-color)]/35"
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
                          <span className="text-[var(--text-color)]">
                            {entry.username}
                          </span>
                          {entry.isCurrentUser && (
                            <span className="rounded bg-[var(--main-color)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--bg-color)]">
                              you
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-sm font-bold text-[var(--main-color)]">
                        {entry.wpm}
                      </td>
                      <td className="py-3 pr-4 text-[var(--text-color)]">
                        {entry.rawWpm}
                      </td>
                      <td className="py-3 pr-4 text-[var(--text-color)]">
                        {entry.accuracy}%
                      </td>
                      <td className="py-3 pr-4 text-[var(--text-color)]">
                        {entry.consistency}%
                      </td>
                      <td className="py-3 text-right text-[var(--sub-color)]">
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

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between font-mono text-xs text-[var(--sub-color)]">
        <span>typcore leaderboards</span>
        <ThemeSwitcher />
      </footer>
    </div>
  );
}
