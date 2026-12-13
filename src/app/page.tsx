import { Suspense } from "react";
import { connection } from "next/server";
import { getConfiguredOAuthProviders, getSafeSessionUser } from "@/auth";
import { TypingTest } from "@/components/TypingTest";
import { TIMED_INITIAL_WORDS } from "@/lib/typing-engine";
import { generateWords } from "@/lib/words";

async function TypingSessionLoader() {
  await connection();
  const initialWords = generateWords(TIMED_INITIAL_WORDS);
  const sessionUser = await getSafeSessionUser({ includeBestWpm: true });
  const oauthProviders = getConfiguredOAuthProviders();

  return (
    <TypingTest
      initialWords={initialWords}
      sessionUser={sessionUser}
      oauthProviders={oauthProviders}
    />
  );
}

function TypingFallback() {
  return (
    <div className="flex min-h-screen w-full flex-col justify-between px-6 py-8 sm:px-10">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <span className="font-mono text-xl font-bold tracking-tight text-text-active">
          typcore
        </span>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center">
        <div className="h-[156px] w-full animate-pulse rounded-xl bg-bg-card/50" />
      </main>
      <div className="h-4" />
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<TypingFallback />}>
      <TypingSessionLoader />
    </Suspense>
  );
}
