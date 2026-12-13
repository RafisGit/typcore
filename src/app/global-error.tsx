"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[var(--bg-main,#1e1e24)] p-6 font-mono text-[var(--text-active,#d1d0c5)]">
        <div className="w-full max-w-md rounded-2xl border border-[var(--color-border,rgba(209,208,197,0.1))] bg-[var(--bg-card,#2c2b30)] p-8">
          <h1 className="text-lg font-bold text-[var(--color-accent,#e2b714)]">
            Unexpected application error
          </h1>
          <p className="mt-2 text-xs text-[var(--color-text-untyped,#646669)]">
            Something went wrong while rendering the page.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 rounded-xl bg-[var(--color-accent,#e2b714)] px-4 py-2 text-xs font-semibold text-[var(--bg-main,#1e1e24)] cursor-pointer"
          >
            reload
          </button>
        </div>
      </body>
    </html>
  );
}
