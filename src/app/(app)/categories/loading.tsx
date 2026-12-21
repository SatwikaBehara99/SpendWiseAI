export default function CategoriesLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="h-8 w-48 animate-pulse rounded bg-muted" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-5" />
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-7" />
      </div>
    </div>
  );
}

