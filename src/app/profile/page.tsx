import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getConfiguredOAuthProviders, getSafeSessionUser } from "@/auth";
import { OAuthButtons } from "@/components/AuthButtons";
import { ProfileDashboard } from "@/components/ProfileDashboard";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { getUserProfileDashboard } from "@/lib/results-service";

async function ProfileLoader() {
  await connection();
  const sessionUser = await getSafeSessionUser();
  const providers = getConfiguredOAuthProviders();

  if (!sessionUser) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-8">
          <h1 className="font-mono text-xl font-bold text-[var(--text-color)]">
            your typing profile
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[var(--sub-color)]">
            Sign in with GitHub or Google to view your personal bests grid, WPM progression chart, and complete test history.
          </p>
          <div className="mt-6">
            <OAuthButtons providers={providers} redirectTo="/profile" />
          </div>
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
            <Link
              href="/"
              className="font-mono text-xs text-[var(--sub-color)] transition-colors hover:text-[var(--main-color)]"
            >
              &larr; back to typing test
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isDatabaseConfigured()) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-8">
          <h1 className="font-mono text-lg font-bold text-[var(--text-color)]">
            database not configured
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[var(--sub-color)]">
            Set <code className="text-[var(--main-color)]">DATABASE_URL</code> in your environment and run Prisma migrations to load persisted profile data.
          </p>
          <div className="mt-6">
            <Link
              href="/"
              className="font-mono text-xs text-[var(--main-color)] hover:underline"
            >
              &larr; back to typing test
            </Link>
          </div>
        </div>
      </div>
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
      <div className="flex min-h-screen w-full flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-8">
          <h1 className="font-mono text-lg font-bold text-[var(--text-color)]">
            unable to load profile
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[var(--sub-color)]">
            A temporary database error prevented loading your typing profile. Please try again in a moment.
          </p>
          <div className="mt-6 flex items-center gap-4 font-mono text-xs">
            <Link
              href="/profile"
              className="rounded-lg bg-[var(--main-color)] px-3.5 py-1.5 font-semibold text-[var(--bg-color)]"
            >
              retry
            </Link>
            <Link
              href="/"
              className="text-[var(--sub-color)] hover:text-[var(--main-color)]"
            >
              &larr; back to typing test
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-8">
          <h1 className="font-mono text-lg font-bold text-[var(--text-color)]">
            profile unavailable
          </h1>
          <p className="mt-2 font-mono text-xs leading-relaxed text-[var(--sub-color)]">
            Your user record could not be found. Please sign in again to recreate your profile.
          </p>
          <div className="mt-6">
            <OAuthButtons providers={providers} redirectTo="/profile" />
          </div>
        </div>
      </div>
    );
  }

  return <ProfileDashboard initialData={dashboard} />;
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 px-6 py-10">
      <div className="h-28 w-full animate-pulse rounded-2xl bg-[var(--sub-alt-color)]" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-[var(--sub-alt-color)]"
          />
        ))}
      </div>
      <div className="h-64 w-full animate-pulse rounded-2xl bg-[var(--sub-alt-color)]" />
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
