import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { getWorkspaceBudgetsData } from "@/lib/finance/budgets";
import { getWorkspaceCategories } from "@/lib/finance/transactions";
import { monthParamSchema } from "@/lib/validations/category-budget";
import { BudgetsWorkspace } from "@/components/features/budgets/budgets-workspace";

export const metadata: Metadata = {
  title: "Monthly Budgets — SpendWise AI",
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function BudgetsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-5" />
        <div className="h-64 animate-pulse rounded-xl bg-muted lg:col-span-7" />
      </div>
    </div>
  );
}

async function BudgetsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<SearchParamsRecord>;
}) {
  const [context, rawSearchParams] = await Promise.all([
    getAuthenticatedWorkspaceContext(),
    searchParamsPromise,
  ]);

  if (!context) redirect("/login");
  if (!context.activeWorkspace) redirect("/settings");

  const rawMonth = Array.isArray(rawSearchParams.month)
    ? rawSearchParams.month[0]
    : rawSearchParams.month;
  const month = monthParamSchema.parse(rawMonth);

  const [budgetsData, categoriesData] = await Promise.all([
    getWorkspaceBudgetsData(context.activeWorkspace.id, month),
    getWorkspaceCategories(context.activeWorkspace.id),
  ]);

  const expenseCategories = categoriesData.categories.filter(
    (c) => c.type === "expense" && !c.is_archived
  );
  const currency = resolveWorkspaceCurrency(
    context.activeWorkspace.currency,
    context.profile?.default_currency
  );

  return (
    <BudgetsWorkspace
      key={`${context.activeWorkspace.id}-${month}`}
      month={month}
      currency={currency}
      workspaceRole={context.activeWorkspace.role}
      overallBudget={budgetsData.overallBudget}
      categoryBudgets={budgetsData.categoryBudgets}
      totalMonthlySpent={budgetsData.totalMonthlySpent}
      monthlyPlan={budgetsData.monthlyPlan}
      expenseCategories={expenseCategories}
      loadError={budgetsData.error ?? categoriesData.error}
    />
  );
}

export default function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  return (
    <Suspense fallback={<BudgetsSkeleton />}>
      <BudgetsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
