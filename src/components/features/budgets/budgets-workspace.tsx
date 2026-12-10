"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PiggyBank,
  Plus,
  Trash2,
} from "lucide-react";
import {
  deleteBudgetAction,
  upsertBudgetAction,
} from "@/lib/finance/budget-actions";
import type { BudgetItemProgress } from "@/lib/finance/budgets";
import type { WorkspaceCategoryOption } from "@/lib/finance/transactions";
import { formatCurrency } from "@/lib/utils";
import type { WorkspaceRole } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface BudgetsWorkspaceProps {
  month: string;
  currency: string;
  workspaceRole: WorkspaceRole;
  overallBudget: BudgetItemProgress | null;
  categoryBudgets: BudgetItemProgress[];
  totalMonthlySpent: number;
  expenseCategories: WorkspaceCategoryOption[];
  loadError: string | null;
}

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:[color-scheme:dark] [&_option]:bg-popover [&_option]:text-popover-foreground";

function BudgetProgressCard({
  item,
  currency,
  canDelete,
  onDelete,
  deletingId,
}: {
  item: BudgetItemProgress;
  currency: string;
  canDelete: boolean;
  onDelete: (id: string) => void;
  deletingId: string | null;
}) {
  const barColor =
    item.status === "exceeded"
      ? "bg-rose-500"
      : item.status === "warning"
        ? "bg-amber-500"
        : "bg-emerald-500";

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.category_color }}
            />
            <CardTitle className="truncate text-base">
              {item.category_name}
            </CardTitle>
          </div>
          <CardDescription className="mt-1">
            {formatCurrency(item.spent_amount, currency)} spent of{" "}
            {formatCurrency(item.limit_amount, currency)}
          </CardDescription>
        </div>

        <div className="flex items-center gap-1.5">
          {item.status === "exceeded" && (
            <Badge variant="destructive">Over budget</Badge>
          )}
          {item.status === "warning" && (
            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300">
              Near limit
            </Badge>
          )}
          {item.status === "healthy" && (
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              On track
            </Badge>
          )}
          {canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={deletingId === item.id}
              onClick={() => onDelete(item.id)}
              aria-label={`Delete budget for ${item.category_name}`}
              className="cursor-pointer text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-2">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${Math.min(100, item.utilization_pct)}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{item.utilization_pct}% used (alert at {item.alert_threshold_pct}%)</span>
          <span
            className={`font-medium tabular-nums ${
              item.remaining_amount < 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-foreground"
            }`}
          >
            {item.remaining_amount >= 0
              ? `${formatCurrency(item.remaining_amount, currency)} left`
              : `${formatCurrency(Math.abs(item.remaining_amount), currency)} over`}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

export function BudgetsWorkspace({
  month,
  currency,
  workspaceRole,
  overallBudget,
  categoryBudgets,
  totalMonthlySpent,
  expenseCategories,
  loadError,
}: BudgetsWorkspaceProps) {
  const router = useRouter();
  const [categoryId, setCategoryId] = React.useState("overall");
  const [limitAmount, setLimitAmount] = React.useState("");
  const [thresholdPct, setThresholdPct] = React.useState("80");
  const [isSaving, setIsSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const canWrite = workspaceRole !== "viewer";
  const canDelete = workspaceRole === "owner" || workspaceRole === "admin";

  async function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    setIsSaving(true);

    const res = await upsertBudgetAction({
      month,
      categoryId,
      limitAmount,
      alertThresholdPct: thresholdPct,
    });
    setIsSaving(false);

    if (res.success) {
      setLimitAmount("");
      setStatusMessage(res.message ?? "Budget saved.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not save budget.");
    }
  }

  async function handleDelete(id: string) {
    setStatusMessage(null);
    setErrorMessage(null);
    setDeletingId(id);

    const res = await deleteBudgetAction(id);
    setDeletingId(null);

    if (res.success) {
      setStatusMessage(res.message ?? "Budget removed.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not delete budget.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Monthly Budgets
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Set monthly spending limits overall and per expense category. Tracked live from workspace transactions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Label htmlFor="budget-month" className="text-xs text-muted-foreground">
            Month
          </Label>
          <Input
            id="budget-month"
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) {
                router.push(`/budgets?month=${e.target.value}`);
              }
            }}
            className="h-9 w-44"
          />
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {(errorMessage || loadError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage ?? loadError}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {canWrite && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="size-4 text-emerald-600 dark:text-emerald-400" />
                Set or Update Budget ({month})
              </CardTitle>
              <CardDescription>
                Choose Overall Monthly Budget or a specific expense category.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveBudget} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="budget-category">Budget target</Label>
                  <select
                    id="budget-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    <option value="overall">Overall Monthly Budget</option>
                    {expenseCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="budget-limit">Monthly limit ({currency})</Label>
                    <Input
                      id="budget-limit"
                      type="number"
                      step="0.01"
                      min="1"
                      value={limitAmount}
                      onChange={(e) => setLimitAmount(e.target.value)}
                      placeholder="1500.00"
                      className="h-10"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="budget-alert">Alert at (%)</Label>
                    <Input
                      id="budget-alert"
                      type="number"
                      min="1"
                      max="100"
                      value={thresholdPct}
                      onChange={(e) => setThresholdPct(e.target.value)}
                      className="h-10"
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSaving}
                  className="h-10 w-full cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
                >
                  {isSaving && <Loader2 className="size-4 animate-spin" />}
                  Save monthly budget
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        <div className={canWrite ? "space-y-4 lg:col-span-7" : "space-y-4 lg:col-span-12"}>
          {overallBudget ? (
            <BudgetProgressCard
              item={overallBudget}
              currency={currency}
              canDelete={canDelete}
              onDelete={handleDelete}
              deletingId={deletingId}
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <PiggyBank className="size-4 text-emerald-600 dark:text-emerald-400" />
                  Overall Monthly Spending ({month})
                </CardTitle>
                <CardDescription>
                  Total workspace expenses this month:{" "}
                  <span className="font-semibold text-foreground">
                    {formatCurrency(totalMonthlySpent, currency)}
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center gap-2 text-xs text-muted-foreground">
                <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                <span>
                  No overall monthly limit set for {month}. Use the form to set an overall workspace cap.
                </span>
              </CardContent>
            </Card>
          )}

          {categoryBudgets.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No category-level budgets set for {month} yet.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {categoryBudgets.map((item) => (
                <BudgetProgressCard
                  key={item.id}
                  item={item}
                  currency={currency}
                  canDelete={canDelete}
                  onDelete={handleDelete}
                  deletingId={deletingId}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
