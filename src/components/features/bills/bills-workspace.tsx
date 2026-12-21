"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import {
  createBillAction,
  deleteBillAction,
  markBillPaidAction,
  updateBillStatusAction,
} from "@/lib/finance/bill-actions";
import type { BillListItem } from "@/lib/finance/bills";
import type { WorkspaceCategoryOption } from "@/lib/finance/transactions";
import { BILL_FREQUENCY_OPTIONS } from "@/lib/validations/bill";
import { formatCurrency, formatShortDate } from "@/lib/utils";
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

interface BillsWorkspaceProps {
  items: BillListItem[];
  monthlyRecurringEstimate: number;
  dueSoonCount: number;
  currency: string;
  workspaceRole: WorkspaceRole;
  expenseCategories: WorkspaceCategoryOption[];
  todayIso: string;
  loadError: string | null;
}

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:[color-scheme:dark] [&_option]:bg-popover [&_option]:text-popover-foreground";

export function BillsWorkspace({
  items,
  monthlyRecurringEstimate,
  dueSoonCount,
  currency,
  workspaceRole,
  expenseCategories,
  todayIso,
  loadError,
}: BillsWorkspaceProps) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [vendor, setVendor] = React.useState("");
  const [kind, setKind] = React.useState<"bill" | "subscription">("bill");
  const [amount, setAmount] = React.useState("");
  const [frequency, setFrequency] = React.useState<
    "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly" | "one_time"
  >("monthly");
  const [nextDueDate, setNextDueDate] = React.useState(todayIso);
  const [categoryId, setCategoryId] = React.useState("");
  const [autopay, setAutopay] = React.useState(false);

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [isCreating, setIsCreating] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const canWrite = workspaceRole !== "viewer";
  const canDelete = workspaceRole === "owner" || workspaceRole === "admin";

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    setIsCreating(true);

    const res = await createBillAction({
      name,
      vendor: vendor || null,
      kind,
      amount,
      frequency,
      nextDueDate,
      categoryId: categoryId || null,
      autopay,
      reminderDaysBefore: 3,
      notes: null,
    });
    setIsCreating(false);

    if (res.success) {
      setName("");
      setVendor("");
      setAmount("");
      setAutopay(false);
      setStatusMessage(res.message ?? "Saved.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not save item.");
    }
  }

  async function handleMarkPaid(id: string) {
    setStatusMessage(null);
    setErrorMessage(null);
    setBusyId(`pay-${id}`);
    const res = await markBillPaidAction(id);
    setBusyId(null);
    if (res.success) {
      setStatusMessage(res.message ?? "Payment recorded.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not record payment.");
    }
  }

  async function handleTogglePause(item: BillListItem) {
    setStatusMessage(null);
    setErrorMessage(null);
    setBusyId(`toggle-${item.id}`);
    const nextStatus = item.status === "paused" ? "active" : "paused";
    const res = await updateBillStatusAction(item.id, nextStatus);
    setBusyId(null);
    if (res.success) {
      setStatusMessage(res.message ?? "Updated.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not update status.");
    }
  }

  async function handleDelete(id: string) {
    setStatusMessage(null);
    setErrorMessage(null);
    setBusyId(`del-${id}`);
    const res = await deleteBillAction(id);
    setBusyId(null);
    if (res.success) {
      setStatusMessage(res.message ?? "Deleted.");
      router.refresh();
    } else {
      setErrorMessage(res.message ?? "Could not delete item.");
    }
  }

  const activeCount = items.filter((i) => i.status === "active").length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Bills &amp; Subscriptions
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track upcoming household bills and recurring subscriptions. Mark paid to log an expense transaction automatically.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Est. Monthly Recurring</CardDescription>
            <Repeat className="size-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">
              {formatCurrency(monthlyRecurringEstimate, currency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Normalized across active frequencies
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Due Within 7 Days</CardDescription>
            <CalendarClock className="size-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{dueSoonCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Active upcoming or overdue items
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Active Tracked Items</CardDescription>
            <CreditCard className="size-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{activeCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {items.length} total bills &amp; subscriptions
            </p>
          </CardContent>
        </Card>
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
                Add Bill or Subscription
              </CardTitle>
              <CardDescription>
                Schedule recurring expenses and autopay tracking.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-1">
                  {(["bill", "subscription"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setKind(k)}
                      className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                        kind === k
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="bill-name">Name</Label>
                    <Input
                      id="bill-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Internet, Netflix"
                      className="h-10"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bill-vendor">Vendor (optional)</Label>
                    <Input
                      id="bill-vendor"
                      value={vendor}
                      onChange={(e) => setVendor(e.target.value)}
                      placeholder="e.g., FiberCorp"
                      className="h-10"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="bill-amount">Amount ({currency})</Label>
                    <Input
                      id="bill-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="h-10"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bill-freq">Frequency</Label>
                    <select
                      id="bill-freq"
                      value={frequency}
                      onChange={(e) =>
                        setFrequency(e.target.value as typeof frequency)
                      }
                      className={SELECT_CLASS}
                    >
                      {BILL_FREQUENCY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="bill-due">Next due date</Label>
                    <Input
                      id="bill-due"
                      type="date"
                      value={nextDueDate}
                      onChange={(e) => setNextDueDate(e.target.value)}
                      className="h-10"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bill-cat">Category</Label>
                    <select
                      id="bill-cat"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="">Uncategorized</option>
                      {expenseCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={autopay}
                    onChange={(e) => setAutopay(e.target.checked)}
                    className="size-4 rounded border-input accent-emerald-600"
                  />
                  <span>Autopay enabled</span>
                </label>

                <Button
                  type="submit"
                  disabled={isCreating}
                  className="h-10 w-full cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
                >
                  {isCreating && <Loader2 className="size-4 animate-spin" />}
                  Add {kind}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        <Card className={canWrite ? "lg:col-span-7" : "lg:col-span-12"}>
          <CardHeader>
            <CardTitle>Scheduled Bills &amp; Subscriptions</CardTitle>
            <CardDescription>
              Ordered by next due date
            </CardDescription>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-10 text-center text-sm text-muted-foreground">
                No bills or subscriptions added yet. Add recurring obligations to track upcoming due dates.
              </div>
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                {items.map((item) => {
                  const isOverdue =
                    item.status === "active" && item.next_due_date < todayIso;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-foreground">
                            {item.name}
                          </p>
                          <Badge variant="outline" className="capitalize text-[10px]">
                            {item.kind}
                          </Badge>
                          {item.autopay && (
                            <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px]">
                              Autopay
                            </Badge>
                          )}
                          {isOverdue && (
                            <Badge variant="destructive" className="text-[10px]">
                              Overdue
                            </Badge>
                          )}
                          {item.status !== "active" && (
                            <Badge variant="secondary" className="capitalize text-[10px]">
                              {item.status}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Due {formatShortDate(item.next_due_date)} ·{" "}
                          <span className="capitalize">
                            {item.frequency.replace("_", "-")}
                          </span>
                          {item.category ? ` · ${item.category.name}` : ""}
                          {item.vendor ? ` · ${item.vendor}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span className="mr-1 text-sm font-semibold tabular-nums text-foreground">
                          {formatCurrency(item.amount, item.currency || currency)}
                        </span>

                        {canWrite && item.status === "active" && (
                          <Button
                            type="button"
                            size="xs"
                            variant="secondary"
                            disabled={busyId === `pay-${item.id}`}
                            onClick={() => handleMarkPaid(item.id)}
                            className="cursor-pointer gap-1"
                          >
                            <CheckCircle2 className="size-3.5 text-emerald-600" />
                            {busyId === `pay-${item.id}` ? "Logging..." : "Mark paid"}
                          </Button>
                        )}

                        {canWrite && item.status !== "paid" && (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={busyId === `toggle-${item.id}`}
                            onClick={() => handleTogglePause(item)}
                            aria-label={
                              item.status === "paused" ? "Resume" : "Pause"
                            }
                            className="cursor-pointer text-muted-foreground"
                          >
                            {item.status === "paused" ? (
                              <PlayCircle className="size-4" />
                            ) : (
                              <PauseCircle className="size-4" />
                            )}
                          </Button>
                        )}

                        {canDelete && (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={busyId === `del-${item.id}`}
                            onClick={() => handleDelete(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="cursor-pointer text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
