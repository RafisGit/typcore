export default function LearnLoading() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-6 py-10 sm:px-10">
      <div className="h-10 w-64 animate-pulse rounded-xl bg-bg-card" />
      <div className="h-40 w-full animate-pulse rounded-2xl bg-bg-card" />
      <div className="h-44 w-full animate-pulse rounded-2xl bg-bg-card" />
      <div className="h-64 w-full animate-pulse rounded-2xl bg-bg-card" />
    </div>
  );
}
