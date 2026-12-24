"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CreditCard,
  Download,
  PiggyBank,
  Sparkles,
  Wallet,
} from "lucide-react";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type {
  AnalyticsRange,
  AnalyticsSummary,
} from "@/lib/finance/analytics-math";
import {
  LazyAnalyticsTrendChart,
  LazyExpenseCategoryChart,
} from "@/components/charts/lazy-charts";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AnalyticsWorkspaceProps {
  summary: AnalyticsSummary | null;
  currency: string;
  workspaceName: string;
  loadError: string | null;
}

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "3m", label: "3 months" },
  { value: "6m", label: "6 months" },
  { value: "12m", label: "12 months" },
  { value: "all", label: "All time" },
];

export function AnalyticsWorkspace({
  summary,
  currency,
  workspaceName,
  loadError,
}: AnalyticsWorkspaceProps) {
  const activeRange = summary?.range ?? "6m";

  const exportParams = new URLSearchParams();
  if (summary?.fromDate) {
    exportParams.set("from", summary.fromDate);
    exportParams.set("to", summary.toDate);
  }
  const exportHref = exportParams.toString()
    ? `/api/export/csv?${exportParams.toString()}`
    : "/api/export/csv";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Reports & Analytics
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Spending patterns, category distribution, and CSV exports for{" "}
            <span className="font-medium text-foreground">{workspaceName}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
            {RANGE_OPTIONS.map((opt) => (
              <Link
                key={opt.value}
                href={`/analytics?range=${opt.value}`}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  activeRange === opt.value
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </Link>
            ))}
          </div>

          <a
            href={exportHref}
            download
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "gap-1.5",
            })}
          >
            <Download className="size-3.5" />
            Export CSV
          </a>

          <Link
            href="/insights"
            className={buttonVariants({
              size: "sm",
              className:
                "gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400",
            })}
          >
            <Sparkles className="size-3.5" />
            AI Insights
          </Link>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{loadError}</p>
        </div>
      )}

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Period Income</CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <ArrowUpRight className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatCurrency(summary.totalIncome, currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summary.transactionCount} total transactions
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Period Expenses</CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <ArrowDownRight className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatCurrency(summary.totalExpenses, currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Avg {formatCurrency(summary.avgMonthlyExpenses, currency)} / mo
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Net Cashflow</CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                  <Wallet className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <p
                  className={`text-2xl font-bold tabular-nums ${
                    summary.netCashflow >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatCurrency(summary.netCashflow, currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summary.fromDate
                    ? `${summary.fromDate} to ${summary.toDate}`
                    : "All recorded dates"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Savings Rate</CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                  <PiggyBank className="size-4" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {summary.savingsRatePct !== null
                    ? `${summary.savingsRatePct}%`
                    : "—"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summary.savingsRatePct !== null
                    ? "Share of income retained"
                    : "Add income to calculate"}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <LazyAnalyticsTrendChart
                data={summary.monthlySeries}
                hasData={summary.transactionCount > 0}
                currency={currency}
              />
            </div>

            <div className="lg:col-span-5">
              <LazyExpenseCategoryChart
                currentMonthData={summary.categoryBreakdown}
                allTimeData={summary.categoryBreakdown}
                currentMonthLabel={
                  activeRange === "all" ? "All Time" : `Last ${activeRange}`
                }
                currency={currency}
              />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Current vs. Previous Month</CardTitle>
                <CardDescription>
                  {summary.monthComparison.currentMonthLabel} compared with{" "}
                  {summary.monthComparison.previousMonthLabel}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <span className="text-muted-foreground">Income</span>
                  <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(summary.monthComparison.currentIncome, currency)}{" "}
                    <span className="text-xs text-muted-foreground">
                      (prev {formatCurrency(summary.monthComparison.previousIncome, currency)})
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <span className="text-muted-foreground">Expenses</span>
                  <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    {formatCurrency(summary.monthComparison.currentExpenses, currency)}{" "}
                    <span className="text-xs text-muted-foreground">
                      (prev {formatCurrency(summary.monthComparison.previousExpenses, currency)})
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <span className="text-muted-foreground">
                    Actual Net (Income − Expenses)
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      summary.monthComparison.currentSavings >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {formatCurrency(summary.monthComparison.currentSavings, currency)}{" "}
                    <span className="text-xs text-muted-foreground">
                      (prev {formatCurrency(summary.monthComparison.previousSavings, currency)})
                    </span>
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <span className="text-muted-foreground">
                    Monthly Budget / Available
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {summary.currentMonthBudgetPlan.hasOverallBudget &&
                    summary.currentMonthBudgetPlan.availableBudget !== null
                      ? `${formatCurrency(summary.currentMonthBudgetPlan.monthlyBudgetLimit ?? 0, currency)} / ${formatCurrency(summary.currentMonthBudgetPlan.availableBudget, currency)} left`
                      : "No budget set"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {summary.currentMonthBudgetPlan.hasBudgetShortfall
                      ? "Budget Shortfall"
                      : "Reserved Savings (Income − Budget)"}
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      !summary.currentMonthBudgetPlan.hasOverallBudget
                        ? "text-muted-foreground"
                        : summary.currentMonthBudgetPlan.hasBudgetShortfall
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-sky-600 dark:text-sky-400"
                    }`}
                  >
                    {summary.currentMonthBudgetPlan.hasOverallBudget &&
                    summary.currentMonthBudgetPlan.reservedSavings !== null
                      ? formatCurrency(
                          summary.currentMonthBudgetPlan.reservedSavings,
                          currency
                        )
                      : "—"}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Daily Income & Expense Totals</CardTitle>
                <CardDescription>
                  Recent daily totals within the selected analytics window
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.dailySeries.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No daily activity recorded in this period.
                  </p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {summary.dailySeries.slice(0, 8).map((day) => (
                      <div
                        key={day.date}
                        className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="font-medium">{formatShortDate(day.date)}</p>
                          <p className="text-xs text-muted-foreground">
                            {day.count} {day.count === 1 ? "entry" : "entries"}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          {day.income > 0 && (
                            <span className="mr-2 font-medium text-emerald-600 dark:text-emerald-400">
                              +{formatCurrency(day.income, currency)}
                            </span>
                          )}
                          {day.expenses > 0 && (
                            <span className="font-medium text-rose-600 dark:text-rose-400">
                              -{formatCurrency(day.expenses, currency)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Category Spending Totals</CardTitle>
                <CardDescription>
                  Ranked expense categories in the selected period
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.categoryBreakdown.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No expense transactions recorded in this date range.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {summary.categoryBreakdown.map((item) => (
                      <div key={item.categoryId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2 font-medium">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate">{item.name}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {item.count}
                            </Badge>
                          </span>
                          <span className="tabular-nums font-medium">
                            {formatCurrency(item.amount, currency)}{" "}
                            <span className="text-xs text-muted-foreground">
                              ({Math.round(item.percentage)}%)
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, Math.max(2, item.percentage))}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="size-4 text-muted-foreground" />
                  Payment Method Breakdown
                </CardTitle>
                <CardDescription>
                  Volume across cards, cash, bank transfers, and UPI
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.paymentMethods.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No payment method activity found in this period.
                  </p>
                ) : (
                  <div className="divide-y divide-border/70">
                    {summary.paymentMethods.map((pm) => (
                      <div
                        key={pm.method}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="text-sm font-medium">{pm.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {pm.count} {pm.count === 1 ? "entry" : "entries"} •{" "}
                            {Math.round(pm.percentageOfExpenses)}% of expenses
                          </p>
                        </div>
                        <div className="text-right text-sm tabular-nums">
                          {pm.expenseTotal > 0 && (
                            <p className="font-semibold text-rose-600 dark:text-rose-400">
                              -{formatCurrency(pm.expenseTotal, currency)}
                            </p>
                          )}
                          {pm.incomeTotal > 0 && (
                            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                              +{formatCurrency(pm.incomeTotal, currency)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
