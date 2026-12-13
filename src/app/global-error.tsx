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
      <body className="flex min-h-screen items-center justify-center bg-[#323437] p-6 font-mono text-[#d1d0c5]">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#2c2e31] p-8">
          <h1 className="text-lg font-bold text-[#e2b714]">
            Unexpected application error
          </h1>
          <p className="mt-2 text-xs text-[#646669]">
            Something went wrong while rendering the page.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 rounded-xl bg-[#e2b714] px-4 py-2 text-xs font-semibold text-[#323437] cursor-pointer"
          >
            reload
          </button>
        </div>
      </body>
    </html>
  );
}
