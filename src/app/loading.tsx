export default function RootLoading() {
  return (
    <div className="flex min-h-screen w-full flex-col justify-between px-6 py-8 sm:px-10">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="h-6 w-28 animate-pulse rounded-lg bg-[var(--sub-alt-color)]" />
        <div className="h-6 w-32 animate-pulse rounded-lg bg-[var(--sub-alt-color)]" />
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-8">
        <div className="h-10 w-full max-w-xl animate-pulse rounded-xl bg-[var(--sub-alt-color)]" />
        <div className="h-[147px] w-full animate-pulse rounded-xl bg-[var(--sub-alt-color)]/60" />
      </main>
      <div className="h-5" />
    </div>
  );
}
