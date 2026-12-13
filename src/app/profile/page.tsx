import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getConfiguredOAuthProviders, getSafeSessionUser } from "@/auth";
import { OAuthButtons } from "@/components/AuthButtons";
import { ProfileDashboard } from "@/components/ProfileDashboard";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { getUserProfileDashboard } from "@/lib/results-service";

function ProfileFallbackShell({ children }: { children: ReactNode }) {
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
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center py-10">
        {children}
      </main>

      <div className="h-4" />
    </div>
  );
}

async function ProfileLoader() {
  await connection();
  const sessionUser = await getSafeSessionUser();
  const providers = getConfiguredOAuthProviders();

  if (!sessionUser) {
    return (
      <ProfileFallbackShell>
        <div className="w-full max-w-md rounded-2xl border border-theme-border bg-bg-card p-8">
          <h1 className="font-mono text-xl font-bold text-text-active">
            your typing profile
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-text-untyped">
            Sign in with GitHub or Google to view your personal bests grid, WPM progression chart, and complete test history.
          </p>
          <div className="mt-6">
            <OAuthButtons providers={providers} redirectTo="/profile" />
          </div>
          <div className="mt-6 border-t border-theme-border pt-4">
            <Link
              href="/"
              className="font-mono text-xs text-text-untyped transition-colors hover:text-accent"
            >
              &larr; back to typing test
            </Link>
          </div>
        </div>
      </ProfileFallbackShell>
    );
  }

  if (!isDatabaseConfigured()) {
    return (
      <ProfileFallbackShell>
        <div className="w-full max-w-md rounded-2xl border border-theme-border bg-bg-card p-8">
          <h1 className="font-mono text-lg font-bold text-text-active">
            database not configured
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-text-untyped">
            Set <code className="text-accent">DATABASE_URL</code> in your environment and run Prisma migrations to load persisted profile data.
          </p>
          <div className="mt-6">
            <Link
              href="/"
              className="font-mono text-xs text-accent hover:underline"
            >
              &larr; back to typing test
            </Link>
          </div>
        </div>
      </ProfileFallbackShell>
    );
  }

  let dashboard = null;
  let loadFailed = false;
  try {
    dashboard = await getUserProfileDashboard(prisma, sessionUser.id, {
      page: 1,
      pageSize: 10,
    });
  } catch (err) {
    console.error("Failed to fetch profile dashboard:", err);
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <ProfileFallbackShell>
        <div className="w-full max-w-md rounded-2xl border border-theme-border bg-bg-card p-8">
          <h1 className="font-mono text-lg font-bold text-text-active">
            unable to load profile
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-text-untyped">
            A temporary database error prevented loading your typing profile. Please try again in a moment.
          </p>
          <div className="mt-6 flex items-center gap-4 font-mono text-xs">
            <Link
              href="/profile"
              className="rounded-lg bg-accent px-3.5 py-1.5 font-semibold text-bg-main"
            >
              retry
            </Link>
            <Link
              href="/"
              className="text-text-untyped hover:text-accent"
            >
              &larr; back to typing test
            </Link>
          </div>
        </div>
      </ProfileFallbackShell>
    );
  }

  if (!dashboard) {
    return (
      <ProfileFallbackShell>
        <div className="w-full max-w-md rounded-2xl border border-theme-border bg-bg-card p-8">
          <h1 className="font-mono text-lg font-bold text-text-active">
            profile unavailable
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-text-untyped">
            Your user record could not be found. Please sign in again to recreate your profile.
          </p>
          <div className="mt-6">
            <OAuthButtons providers={providers} redirectTo="/profile" />
          </div>
        </div>
      </ProfileFallbackShell>
    );
  }

  return <ProfileDashboard initialData={dashboard} />;
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 px-6 py-10">
      <div className="h-28 w-full animate-pulse rounded-2xl bg-bg-card" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-bg-card"
          />
        ))}
      </div>
      <div className="h-64 w-full animate-pulse rounded-2xl bg-bg-card" />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileLoader />
    </Suspense>
  );
}
