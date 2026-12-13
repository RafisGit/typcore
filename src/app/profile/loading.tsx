export default function ProfileLoading() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 px-6 py-10 sm:px-10">
      <div className="h-28 w-full animate-pulse rounded-2xl bg-[var(--sub-alt-color)]" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-[var(--sub-alt-color)]"
          />
        ))}
      </div>
      <div className="h-64 w-full animate-pulse rounded-2xl bg-[var(--sub-alt-color)]" />
    </div>
  );
}
