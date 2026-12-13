"use client";

import { RouteErrorView } from "@/components/RouteErrorView";

export default function ProfileError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteErrorView
      title="Unable to load profile"
      error={error}
      retry={retry}
    />
  );
}
