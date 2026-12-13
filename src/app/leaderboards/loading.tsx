export default function LeaderboardsLoading() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-10 sm:px-10">
      <div className="h-12 w-64 animate-pulse rounded-xl bg-[var(--sub-alt-color)]" />
      <div className="h-12 w-full animate-pulse rounded-xl bg-[var(--sub-alt-color)]" />
      <div className="h-96 w-full animate-pulse rounded-2xl bg-[var(--sub-alt-color)]" />
    </div>
  );
}
