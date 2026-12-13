"use client";

import { RouteErrorView } from "@/components/RouteErrorView";

export default function LeaderboardsError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteErrorView
      title="Unable to load leaderboards"
      error={error}
      retry={retry}
    />
  );
}
