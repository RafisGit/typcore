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
      <div className="w-full max-w-md rounded-2xl border border-theme-border bg-bg-card p-8">
        <p className="font-mono text-xs uppercase tracking-wider text-error">
          error
        </p>
        <h1 className="mt-1 font-mono text-xl font-bold text-text-active">
          {title}
        </h1>
        <p className="mt-2 font-mono text-xs leading-relaxed text-text-untyped">
          {message}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3 font-mono text-xs">
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-xl bg-accent px-4 py-2 font-semibold text-bg-main transition-opacity hover:opacity-90 cursor-pointer"
          >
            try again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-theme-border px-4 py-2 text-text-active transition-colors hover:border-accent"
          >
            back to test
          </Link>
        </div>
      </div>
    </main>
  );
}
