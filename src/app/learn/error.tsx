"use client";

import { RouteErrorView } from "@/components/RouteErrorView";

export default function LearnError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteErrorView
      title="Unable to load touch-typing lessons"
      error={error}
      retry={retry}
    />
  );
}
