import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { getWorkspaceAnalyticsData } from "@/lib/finance/analytics";
import { isValidIsoDate } from "@/lib/validations/transaction";
import { AnalyticsWorkspace } from "@/components/features/analytics/analytics-workspace";

export const metadata: Metadata = {
  title: "Analytics & Reports — SpendWise AI",
};

function AnalyticsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
      </div>
      <div className="h-80 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

async function AnalyticsContent({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const [context, resolvedParams] = await Promise.all([
    getAuthenticatedWorkspaceContext(),
    searchParams,
  ]);

  if (!context) redirect("/login");
  if (!context.activeWorkspace) redirect("/settings");

  const validFrom =
    resolvedParams.from && isValidIsoDate(resolvedParams.from)
      ? resolvedParams.from
      : null;
  const validTo =
    resolvedParams.to && isValidIsoDate(resolvedParams.to)
      ? resolvedParams.to
      : null;

  const analyticsData = await getWorkspaceAnalyticsData(
    context.activeWorkspace.id,
    resolvedParams.range,
    validFrom || validTo ? { from: validFrom, to: validTo } : undefined
  );

  const currency = resolveWorkspaceCurrency(
    context.activeWorkspace.currency,
    context.profile?.default_currency
  );

  return (
    <AnalyticsWorkspace
      summary={analyticsData.summary}
      currency={currency}
      workspaceName={context.activeWorkspace.name}
      loadError={analyticsData.error}
    />
  );
}

export default function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  return (
    <Suspense fallback={<AnalyticsSkeleton />}>
      <AnalyticsContent searchParams={searchParams} />
    </Suspense>
  );
}
