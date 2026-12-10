import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Scale,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { FinancialDashboardSummary } from "@/lib/finance/summary";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";

interface SummaryCardsProps {
  summary: FinancialDashboardSummary;
  currency: string;
}

export function SummaryCards({ summary, currency }: SummaryCardsProps) {
  const balancePositive = summary.totalBalance >= 0;
  const savingsPositive = summary.monthlySavings >= 0;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardDescription>Total Balance</CardDescription>
          <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <Scale className="size-4" />
          </span>
        </CardHeader>
        <CardContent>
          <p
            className={`text-2xl font-semibold tracking-tight ${
              balancePositive
                ? "text-foreground"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatCurrency(summary.totalBalance, currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.transactionCount === 0
              ? "No transactions recorded yet"
              : `Net across ${summary.transactionCount} transaction${summary.transactionCount === 1 ? "" : "s"}`}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardDescription>Total Income</CardDescription>
          <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <ArrowDownLeft className="size-4" />
          </span>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400">
            {formatCurrency(summary.totalIncome, currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            This month: {formatCurrency(summary.monthlyIncome, currency)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardDescription>Total Expenses</CardDescription>
          <span className="flex size-8 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <ArrowUpRight className="size-4" />
          </span>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-semibold tracking-tight text-rose-600 dark:text-rose-400">
            {formatCurrency(summary.totalExpenses, currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            This month: {formatCurrency(summary.monthlyExpenses, currency)}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardDescription>Monthly Savings</CardDescription>
          <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400">
            <PiggyBank className="size-4" />
          </span>
        </CardHeader>
        <CardContent>
          <p
            className={`text-2xl font-semibold tracking-tight ${
              savingsPositive
                ? "text-foreground"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatCurrency(summary.monthlySavings, currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.monthlySavingsRatePct !== null
              ? `${summary.monthlySavingsRatePct}% savings rate (${summary.currentMonthLabel})`
              : `${summary.currentMonthLabel} · No income recorded`}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
