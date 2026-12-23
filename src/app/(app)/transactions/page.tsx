import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { resolveWorkspaceCurrency } from "@/lib/utils";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import {
  getPaginatedTransactions,
  getWorkspaceCategories,
  getWorkspaceMonthDayMarkers,
} from "@/lib/finance/transactions";
import { getLocalMonthKey } from "@/lib/finance/summary";
import { monthParamSchema } from "@/lib/validations/category-budget";
import { transactionFilterSchema } from "@/lib/validations/transaction";
import { TransactionsWorkspace } from "@/components/features/transactions/transactions-workspace";
import { TransactionsSkeleton } from "@/components/features/transactions/transactions-skeleton";

export const metadata: Metadata = {
  title: "Transactions — SpendWise AI",
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function getSingleParam(
  params: SearchParamsRecord,
  key: string
): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

async function TransactionsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<SearchParamsRecord>;
}) {
  const [context, rawSearchParams] = await Promise.all([
    getAuthenticatedWorkspaceContext(),
    searchParamsPromise,
  ]);

  if (!context) {
    redirect("/login");
  }

  const { user, profile, activeWorkspace } = context;

  if (!activeWorkspace) {
    return (
      <div className="mx-auto max-w-4xl">
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium">No active workspace found</p>
            <p className="mt-0.5 text-xs opacity-90">
              A personal or family workspace is required before managing transactions.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const filters = transactionFilterSchema.parse({
    q: getSingleParam(rawSearchParams, "q"),
    type: getSingleParam(rawSearchParams, "type"),
    categoryId: getSingleParam(rawSearchParams, "categoryId"),
    from: getSingleParam(rawSearchParams, "from"),
    to: getSingleParam(rawSearchParams, "to"),
    page: getSingleParam(rawSearchParams, "page"),
  });

  const rawMonth = getSingleParam(rawSearchParams, "month");
  const fallbackMonth =
    filters.from && /^\d{4}-\d{2}/.test(filters.from)
      ? filters.from.slice(0, 7)
      : getLocalMonthKey();
  const calendarMonth = monthParamSchema.parse(rawMonth ?? fallbackMonth);
  const showCalendarDefault =
    getSingleParam(rawSearchParams, "cal") === "1" ||
    Boolean(rawMonth) ||
    Boolean(filters.from && filters.from === filters.to);

  const [categoriesResult, transactionsResult, dayMarkers] = await Promise.all([
    getWorkspaceCategories(activeWorkspace.id),
    getPaginatedTransactions(activeWorkspace.id, filters),
    getWorkspaceMonthDayMarkers(activeWorkspace.id, calendarMonth),
  ]);

  const currency = resolveWorkspaceCurrency(
    activeWorkspace.currency,
    profile?.default_currency
  );

  return (
    <TransactionsWorkspace
      key={`${filters.q}|${filters.type}|${filters.categoryId}|${filters.from}|${filters.to}|${transactionsResult.page}|${calendarMonth}`}
      result={transactionsResult}
      categories={categoriesResult.categories}
      filters={{ ...filters, page: transactionsResult.page }}
      calendarMonth={calendarMonth}
      dayMarkers={dayMarkers}
      defaultCalendarOpen={showCalendarDefault}
      currency={currency}
      workspaceId={activeWorkspace.id}
      currentUserId={user.id}
      workspaceRole={activeWorkspace.role}
      loadError={categoriesResult.error}
    />
  );
}

export default function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  return (
    <Suspense fallback={<TransactionsSkeleton />}>
      <TransactionsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
