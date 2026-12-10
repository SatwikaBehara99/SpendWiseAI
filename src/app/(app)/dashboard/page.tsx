import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Layers,
  Plus,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { getWorkspaceDashboardData } from "@/lib/finance/dashboard";
import { formatShortDate, resolveWorkspaceCurrency } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SummaryCards } from "@/components/features/dashboard/summary-cards";
import { RecentTransactionsCard } from "@/components/features/dashboard/recent-transactions-card";
import { DashboardSkeleton } from "@/components/features/dashboard/dashboard-skeleton";
import { MonthlyCashflowChart } from "@/components/charts/monthly-cashflow-chart";
import { ExpenseCategoryChart } from "@/components/charts/expense-category-chart";

export const metadata: Metadata = {
  title: "Dashboard — SpendWise AI",
};

async function DashboardContent() {
  const context = await getAuthenticatedWorkspaceContext();

  if (!context) {
    redirect("/login");
  }

  const { user, profile, activeWorkspace, systemCategoryCount } = context;

  const displayName =
    profile?.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "") ||
    user.email?.split("@")[0] ||
    "there";

  const currency = resolveWorkspaceCurrency(
    activeWorkspace?.currency,
    profile?.default_currency
  );

  const dashboardResult = activeWorkspace
    ? await getWorkspaceDashboardData(activeWorkspace.id)
    : { summary: null, error: null };

  const { summary, error: dashboardError } = dashboardResult;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Welcome back, {displayName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Financial overview for{" "}
            <span className="font-medium text-foreground">
              {activeWorkspace?.name ?? "your workspace"}
            </span>
            .
          </p>
        </div>

        {activeWorkspace && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-emerald-600/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              {activeWorkspace.name}
            </Badge>
            <Badge variant="outline" className="capitalize">
              {activeWorkspace.role}
            </Badge>
            <Badge variant="outline">{currency}</Badge>
            {activeWorkspace.role !== "viewer" && (
              <Link
                href="/transactions"
                className={buttonVariants({
                  size: "sm",
                  className:
                    "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400",
                })}
              >
                <Plus className="size-3.5" />
                Manage transactions
              </Link>
            )}
          </div>
        )}
      </div>

      {!activeWorkspace && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium">Personal workspace not found</p>
            <p className="mt-0.5 text-xs opacity-90">
              If this account was created before database migrations ran, ensure the{" "}
              <code>on_auth_user_created</code> trigger is active and sign up with a new account or provision the workspace in Supabase.
            </p>
          </div>
        </div>
      )}

      {dashboardError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium">Unable to load transactions</p>
            <p className="mt-0.5 text-xs opacity-90">{dashboardError}</p>
          </div>
        </div>
      )}

      {summary && (
        <>
          <SummaryCards summary={summary} currency={currency} />

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <MonthlyCashflowChart
                data={summary.monthlySeries}
                hasData={summary.hasCashflowData}
                currency={currency}
              />
            </div>

            <div className="lg:col-span-5">
              <ExpenseCategoryChart
                currentMonthData={summary.expenseByCategoryCurrentMonth}
                allTimeData={summary.expenseByCategoryAllTime}
                currentMonthLabel={summary.currentMonthLabel}
                currency={currency}
              />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <RecentTransactionsCard
                transactions={summary.recentTransactions}
                currency={currency}
              />
            </div>

            <div className="lg:col-span-5">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <UserCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                    Workspace &amp; Security
                  </CardTitle>
                  <CardDescription>
                    Live RLS-scoped status for your active workspace
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="text-muted-foreground">Account</span>
                    <span className="truncate font-medium text-foreground">
                      {profile?.email ?? user.email}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="text-muted-foreground">Workspace</span>
                    <span className="font-medium capitalize text-foreground">
                      {activeWorkspace?.type ?? "personal"} · {activeWorkspace?.role ?? "owner"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Layers className="size-3.5" />
                      Available Categories
                    </span>
                    <span className="font-medium text-foreground">
                      {systemCategoryCount} system categories
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      Data Protection
                    </span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      Supabase RLS Active
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Member Since</span>
                    <span className="font-medium text-foreground">
                      {profile?.created_at
                        ? formatShortDate(profile.created_at)
                        : "Today"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
