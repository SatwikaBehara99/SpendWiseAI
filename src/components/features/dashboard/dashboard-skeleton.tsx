export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-64 animate-pulse rounded bg-muted" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
        </div>
        <div className="h-6 w-36 animate-pulse rounded-full bg-muted" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-xl bg-muted lg:col-span-7" />
        <div className="h-80 animate-pulse rounded-xl bg-muted lg:col-span-5" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-7" />
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-5" />
      </div>
    </div>
  );
}
