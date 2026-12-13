"use client";

import { RouteErrorView } from "@/components/RouteErrorView";

export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <RouteErrorView title="Unable to load typcore" error={error} retry={retry} />;
}
