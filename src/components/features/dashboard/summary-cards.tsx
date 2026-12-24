import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Scale,
  Target,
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
  const plan = summary.monthlyPlan;
  const availablePositive = (plan.availableBudget ?? 0) >= 0;
  const reservedPositive = (plan.reservedSavings ?? plan.actualMonthlyNet) >= 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Card className="border-emerald-500/30">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-foreground">
              Available Budget
            </CardDescription>
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Scale className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            {plan.hasOverallBudget && plan.availableBudget !== null ? (
              <>
                <p
                  className={`text-2xl font-semibold tracking-tight ${
                    availablePositive
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatCurrency(plan.availableBudget, currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {plan.isOverBudget
                    ? `Over budget by ${formatCurrency(plan.overBudgetAmount, currency)}`
                    : `Budget (${formatCurrency(plan.monthlyBudgetLimit ?? 0, currency)}) − expenses`}
                </p>
              </>
            ) : (
              <>
                <p className="text-2xl font-semibold tracking-tight text-muted-foreground">
                  Not set
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  <Link
                    href="/budgets"
                    className="font-medium text-emerald-600 underline-offset-2 hover:underline dark:text-emerald-400"
                  >
                    Set a monthly budget
                  </Link>{" "}
                  to track spendable funds
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Monthly Income</CardDescription>
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <ArrowDownLeft className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.monthlyIncome, currency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.currentMonthLabel} · All-time:{" "}
              {formatCurrency(summary.totalIncome, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Monthly Budget</CardDescription>
            <span className="flex size-8 items-center justify-center rounded-lg bg-teal-500/12 text-teal-600 dark:text-teal-400">
              <Target className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tracking-tight text-foreground">
              {plan.hasOverallBudget && plan.monthlyBudgetLimit !== null
                ? formatCurrency(plan.monthlyBudgetLimit, currency)
                : "Not set"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Spending limit only (not added to income)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Monthly Expenses</CardDescription>
            <span className="flex size-8 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400">
              <ArrowUpRight className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tracking-tight text-rose-600 dark:text-rose-400">
              {formatCurrency(summary.monthlyExpenses, currency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.currentMonthLabel} · All-time:{" "}
              {formatCurrency(summary.totalExpenses, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>
              {plan.hasBudgetShortfall
                ? "Budget Shortfall"
                : plan.hasOverallBudget
                  ? "Reserved Savings"
                  : "Monthly Net Cashflow"}
            </CardDescription>
            <span className="flex size-8 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <PiggyBank className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            {plan.hasOverallBudget && plan.reservedSavings !== null ? (
              <>
                <p
                  className={`text-2xl font-semibold tracking-tight ${
                    reservedPositive
                      ? "text-sky-600 dark:text-sky-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatCurrency(plan.reservedSavings, currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {plan.hasBudgetShortfall
                    ? `Budget exceeds income by ${formatCurrency(plan.budgetShortfallAmount, currency)}`
                    : "Unallocated income (Income − Budget)"}
                </p>
              </>
            ) : (
              <>
                <p
                  className={`text-2xl font-semibold tracking-tight ${
                    plan.actualMonthlyNet >= 0
                      ? "text-foreground"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatCurrency(plan.actualMonthlyNet, currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Set an overall budget to track Reserved Savings
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {(plan.isOverBudget || plan.hasBudgetShortfall) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-0.5">
            {plan.isOverBudget && (
              <p>
                <strong>Over-budget warning:</strong> Monthly expenses exceeded your{" "}
                {formatCurrency(plan.monthlyBudgetLimit ?? 0, currency)} budget by{" "}
                {formatCurrency(plan.overBudgetAmount, currency)}.
              </p>
            )}
            {plan.hasBudgetShortfall && (
              <p>
                <strong>Budget shortfall warning:</strong> Your{" "}
                {formatCurrency(plan.monthlyBudgetLimit ?? 0, currency)} monthly budget exceeds this month&apos;s{" "}
                {formatCurrency(plan.monthlyIncome, currency)} income by{" "}
                {formatCurrency(plan.budgetShortfallAmount, currency)}.
              </p>
            )}
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        All-time net cashflow across {summary.transactionCount} transaction
        {summary.transactionCount === 1 ? "" : "s"}:{" "}
        <span className="font-medium text-foreground">
          {formatCurrency(summary.totalBalance, currency)}
        </span>
      </p>
    </div>
  );
}
