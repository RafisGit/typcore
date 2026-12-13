import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getConfiguredOAuthProviders, getSafeSessionUser } from "@/auth";
import { OAuthButtons } from "@/components/AuthButtons";

async function SignInContent() {
  await connection();
  const sessionUser = await getSafeSessionUser();
  if (sessionUser) {
    redirect("/profile");
  }

  const providers = getConfiguredOAuthProviders();

  return (
    <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-8">
      <h1 className="font-mono text-xl font-bold text-[var(--text-color)]">
        sign in to typcore
      </h1>
      <p className="mt-2 font-mono text-xs leading-relaxed text-[var(--sub-color)]">
        Save your typing test scores, track personal bests across every mode, and view your WPM progression over time.
      </p>

      <div className="mt-6">
        <OAuthButtons providers={providers} redirectTo="/profile" />
      </div>

      <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
        <Link
          href="/"
          className="font-mono text-xs text-[var(--sub-color)] transition-colors hover:text-[var(--main-color)]"
        >
          &larr; continue as guest
        </Link>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center px-6 py-10">
      <Suspense
        fallback={
          <div className="h-56 w-full max-w-md animate-pulse rounded-2xl bg-[var(--sub-alt-color)]" />
        }
      >
        <SignInContent />
      </Suspense>
    </main>
  );
}
