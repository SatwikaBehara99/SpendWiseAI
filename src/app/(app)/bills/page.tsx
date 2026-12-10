import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { getWorkspaceBills } from "@/lib/finance/bills";
import { getWorkspaceCategories } from "@/lib/finance/transactions";
import { BillsWorkspace } from "@/components/features/bills/bills-workspace";

export const metadata: Metadata = {
  title: "Bills & Subscriptions — SpendWise AI",
};

function BillsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
        <div className="h-28 animate-pulse rounded-xl bg-muted" />
      </div>
      <div className="h-80 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

async function BillsContent() {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context) redirect("/login");
  if (!context.activeWorkspace) redirect("/settings");

  const [billsData, categoriesData] = await Promise.all([
    getWorkspaceBills(context.activeWorkspace.id),
    getWorkspaceCategories(context.activeWorkspace.id),
  ]);

  const expenseCategories = categoriesData.categories.filter(
    (c) => c.type === "expense"
  );
  const currency = resolveWorkspaceCurrency(
    context.activeWorkspace.currency,
    context.profile?.default_currency
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <BillsWorkspace
      items={billsData.items}
      monthlyRecurringEstimate={billsData.monthlyRecurringEstimate}
      dueSoonCount={billsData.dueSoonCount}
      currency={currency}
      workspaceRole={context.activeWorkspace.role}
      expenseCategories={expenseCategories}
      todayIso={todayIso}
      loadError={billsData.error ?? categoriesData.error}
    />
  );
}

export default function BillsPage() {
  return (
    <Suspense fallback={<BillsSkeleton />}>
      <BillsContent />
    </Suspense>
  );
}
