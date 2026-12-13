import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { getConfiguredOAuthProviders, getSafeSessionUser } from "@/auth";
import { LearnWorkspace } from "@/components/LearnWorkspace";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { generateLessonContent } from "@/lib/tutorial-curriculum";
import {
  getNextUnlockedLessonId,
  getUserTutorialProgress,
  type TutorialProgressState,
} from "@/lib/tutorial-progress";

export const metadata: Metadata = {
  title: "Learn Touch Typing — typcore",
  description:
    "Master touch typing from scratch with 12 progressive lessons, strict key drills, interactive finger-placement keyboard guides, and progress tracking.",
};

async function LearnLoader() {
  await connection();
  const sessionUser = await getSafeSessionUser({ includeBestWpm: true });
  const oauthProviders = getConfiguredOAuthProviders();

  let serverProgress: TutorialProgressState | null = null;
  if (sessionUser && isDatabaseConfigured()) {
    try {
      serverProgress = await getUserTutorialProgress(prisma, sessionUser.id);
    } catch {
      // Fall back gracefully to localStorage when DB is transiently unavailable
    }
  }

  const initialLessonId = serverProgress
    ? serverProgress.currentLessonId || getNextUnlockedLessonId(serverProgress)
    : 1;
  const initialWords = generateLessonContent(initialLessonId);

  return (
    <LearnWorkspace
      initialLessonId={initialLessonId}
      initialWords={initialWords}
      sessionUser={sessionUser}
      oauthProviders={oauthProviders}
      initialServerProgress={serverProgress}
    />
  );
}

function LearnSkeleton() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-10 sm:px-10">
      <div className="h-10 w-64 animate-pulse rounded-xl bg-bg-card" />
      <div className="h-40 w-full animate-pulse rounded-2xl bg-bg-card" />
      <div className="h-44 w-full animate-pulse rounded-2xl bg-bg-card" />
      <div className="h-64 w-full animate-pulse rounded-2xl bg-bg-card" />
    </div>
  );
}

export default function LearnPage() {
  return (
    <Suspense fallback={<LearnSkeleton />}>
      <LearnLoader />
    </Suspense>
  );
}
