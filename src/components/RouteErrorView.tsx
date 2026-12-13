"use client";

import Link from "next/link";
import { useEffect } from "react";

interface RouteErrorViewProps {
  title?: string;
  error: unknown;
  retry: () => void;
}

export function RouteErrorView({
  title = "Something went wrong",
  error,
  retry,
}: RouteErrorViewProps) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
  }, [error]);

  const rawMessage = error instanceof Error ? error.message : "";
  const isSafeUserMessage =
    process.env.NODE_ENV !== "production" &&
    rawMessage.length > 0 &&
    !/DATABASE_URL|AUTH_SECRET|TEST_TOKEN_SECRET|UPSTASH_|\.env|prisma|postgres|sql|[A-Z]:\\|^\s*at /im.test(
      rawMessage
    );

  const message = isSafeUserMessage
    ? rawMessage
    : "An unexpected error occurred while rendering this view. Please try again.";

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-8">
        <p className="font-mono text-xs uppercase tracking-wider text-[var(--error-color)]">
          error
        </p>
        <h1 className="mt-1 font-mono text-xl font-bold text-[var(--text-color)]">
          {title}
        </h1>
        <p className="mt-2 font-mono text-xs leading-relaxed text-[var(--sub-color)]">
          {message}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3 font-mono text-xs">
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-xl bg-[var(--main-color)] px-4 py-2 font-semibold text-[var(--bg-color)] transition-opacity hover:opacity-90 cursor-pointer"
          >
            try again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-[var(--text-color)] transition-colors hover:border-[var(--main-color)]"
          >
            back to test
          </Link>
        </div>
      </div>
    </main>
  );
}
