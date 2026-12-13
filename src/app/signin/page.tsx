import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getConfiguredOAuthProviders, getSafeSessionUser } from "@/auth";
import { OAuthButtons } from "@/components/AuthButtons";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

async function SignInContent() {
  await connection();
  const sessionUser = await getSafeSessionUser();
  if (sessionUser) {
    redirect("/profile");
  }

  const providers = getConfiguredOAuthProviders();

  return (
    <div className="w-full max-w-md rounded-2xl border border-theme-border bg-bg-card p-8 transition-colors duration-200">
      <h1 className="font-mono text-xl font-bold text-text-active">
        sign in to typcore
      </h1>
      <p className="mt-2 font-mono text-xs leading-relaxed text-text-untyped">
        Save your typing test scores, track personal bests across every mode, and view your WPM progression over time.
      </p>

      <div className="mt-6">
        <OAuthButtons providers={providers} redirectTo="/profile" />
      </div>

      <div className="mt-6 border-t border-theme-border pt-4">
        <Link
          href="/"
          className="font-mono text-xs text-text-untyped transition-colors hover:text-accent"
        >
          &larr; continue as guest
        </Link>
      </div>
    </div>
  );
}

export default function SignInPage() {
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
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center py-10">
        <Suspense
          fallback={
            <div className="h-56 w-full max-w-md animate-pulse rounded-2xl bg-bg-card" />
          }
        >
          <SignInContent />
        </Suspense>
      </main>

      <div className="h-4" />
    </div>
  );
}
