"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { getReceiptSignedUrlAction } from "@/lib/finance/actions";
import { getLocalIsoDate, getLocalMonthKey } from "@/lib/finance/summary";
import type {
  PaginatedTransactionsResult,
  TransactionListItem,
  WebCalendarDayMarker,
  WorkspaceCategoryOption,
} from "@/lib/finance/transactions";
import {
  PAYMENT_METHOD_OPTIONS,
  type TransactionFilters,
} from "@/lib/validations/transaction";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { WorkspaceRole } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TransactionFormDialog } from "@/components/features/transactions/transaction-form-dialog";
import { DeleteTransactionDialog } from "@/components/features/transactions/delete-transaction-dialog";

interface TransactionsWorkspaceProps {
  result: PaginatedTransactionsResult;
  categories: WorkspaceCategoryOption[];
  filters: TransactionFilters;
  calendarMonth: string;
  dayMarkers: Record<string, WebCalendarDayMarker>;
  defaultCalendarOpen?: boolean;
  currency: string;
  workspaceId: string;
  currentUserId: string;
  workspaceRole: WorkspaceRole;
  loadError: string | null;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

function shiftIsoDay(isoDay: string, delta: number): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function buildWebCalendarCells(monthKey: string): {
  title: string;
  cells: Array<{ day: number; iso: string } | null>;
} {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const first = new Date(Date.UTC(year, monthIdx, 1, 12, 0, 0));
  const days = new Date(Date.UTC(year, monthIdx + 1, 0, 12, 0, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const title = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(first);
  const cells: Array<{ day: number; iso: string } | null> = [];
  for (let i = 0; i < lead; i += 1) cells.push(null);
  for (let d = 1; d <= days; d += 1) {
    cells.push({
      day: d,
      iso: `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return { title, cells };
}

const FILTER_SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-sm text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:[color-scheme:dark] [&_option]:bg-popover [&_option]:text-popover-foreground";

function getPaymentMethodLabel(value: string | null): string {
  if (!value) return "—";
  const match = PAYMENT_METHOD_OPTIONS.find((opt) => opt.value === value);
  return match ? match.label : value;
}

function buildFilterUrl(
  next: TransactionFilters,
  opts?: { month?: string; cal?: boolean }
): string {
  const params = new URLSearchParams();
  if (next.q.trim()) params.set("q", next.q.trim());
  if (next.type !== "all") params.set("type", next.type);
  if (next.categoryId !== "all") params.set("categoryId", next.categoryId);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));
  if (opts?.month) params.set("month", opts.month);
  if (opts?.cal) params.set("cal", "1");

  const query = params.toString();
  return query ? `/transactions?${query}` : "/transactions";
}

export function TransactionsWorkspace({
  result,
  categories,
  filters,
  calendarMonth,
  dayMarkers,
  defaultCalendarOpen = false,
  currency,
  workspaceId,
  currentUserId,
  workspaceRole,
  loadError,
}: TransactionsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const [searchInput, setSearchInput] = React.useState(filters.q);
  const [typeInput, setTypeInput] = React.useState(filters.type);
  const [categoryInput, setCategoryInput] = React.useState(filters.categoryId);
  const [fromInput, setFromInput] = React.useState(filters.from);
  const [toInput, setToInput] = React.useState(filters.to);
  const [calendarOpen, setCalendarOpen] = React.useState(defaultCalendarOpen);
  const [defaultNewDate, setDefaultNewDate] = React.useState<string | undefined>(
    undefined
  );

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTx, setEditingTx] = React.useState<TransactionListItem | null>(
    null
  );
  const [deletingTx, setDeletingTx] = React.useState<TransactionListItem | null>(
    null
  );
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const canCreate = workspaceRole !== "viewer";

  function canMutateRow(tx: TransactionListItem): boolean {
    if (workspaceRole === "owner" || workspaceRole === "admin") {
      return true;
    }
    if (workspaceRole === "member") {
      return tx.user_id === currentUserId;
    }
    return false;
  }

  const hasActiveFilters = Boolean(
    filters.q ||
      filters.type !== "all" ||
      filters.categoryId !== "all" ||
      filters.from ||
      filters.to
  );

  const visibleCategories = React.useMemo(() => {
    if (typeInput === "all") return categories;
    return categories.filter((c) => c.type === typeInput);
  }, [categories, typeInput]);

  function navigateWithFilters(
    next: TransactionFilters,
    opts?: { month?: string; cal?: boolean }
  ) {
    startTransition(() => {
      router.push(buildFilterUrl(next, opts));
    });
  }

  function handleSelectSingleDate(isoDate: string) {
    setFromInput(isoDate);
    setToInput(isoDate);
    navigateWithFilters(
      {
        q: searchInput.trim(),
        type: typeInput,
        categoryId: categoryInput,
        from: isoDate,
        to: isoDate,
        page: 1,
      },
      { month: isoDate.slice(0, 7), cal: true }
    );
  }

  const todayIso = getLocalIsoDate();
  const singleSelectedDate =
    filters.from && filters.from === filters.to ? filters.from : null;
  const selectedDayMarker = singleSelectedDate
    ? dayMarkers[singleSelectedDate] ?? { income: 0, expenses: 0, count: 0 }
    : null;
  const { title: calendarTitle, cells: calendarCells } = React.useMemo(
    () => buildWebCalendarCells(calendarMonth),
    [calendarMonth]
  );

  function handleApplyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigateWithFilters({
      q: searchInput.trim(),
      type: typeInput,
      categoryId: categoryInput,
      from: fromInput,
      to: toInput,
      page: 1,
    });
  }

  function handleResetFilters() {
    setSearchInput("");
    setTypeInput("all");
    setCategoryInput("all");
    setFromInput("");
    setToInput("");
    navigateWithFilters({
      q: "",
      type: "all",
      categoryId: "all",
      from: "",
      to: "",
      page: 1,
    });
  }

  function handleOpenCreate(presetDate?: string) {
    setEditingTx(null);
    setDefaultNewDate(presetDate);
    setFormOpen(true);
  }

  function handleOpenEdit(tx: TransactionListItem) {
    setEditingTx(tx);
    setDefaultNewDate(undefined);
    setFormOpen(true);
  }

  async function handleViewReceipt(receiptPath: string) {
    const res = await getReceiptSignedUrlAction(receiptPath);
    if (res.success && res.url) {
      window.open(res.url, "_blank", "noopener,noreferrer");
    } else {
      setStatusMessage(res.message ?? "Could not open receipt.");
    }
  }

  const startItem =
    result.totalCount === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const endItem = Math.min(result.totalCount, result.page * result.pageSize);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Transactions
            </h1>
            <Badge variant="outline">{result.totalCount} total</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage income and expenses in your active workspace. Changes update dashboard metrics automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={calendarOpen ? "secondary" : "outline"}
            onClick={() => setCalendarOpen((prev) => !prev)}
            className="h-10 cursor-pointer gap-2"
          >
            <CalendarDays className="size-4" />
            {calendarOpen ? "Hide Calendar" : "Calendar History"}
          </Button>
          {canCreate && (
            <Button
              type="button"
              onClick={() => handleOpenCreate(singleSelectedDate ?? undefined)}
              className="h-10 cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <Plus className="size-4" />
              Add transaction
            </Button>
          )}
        </div>
      </div>

      {calendarOpen && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() =>
                  navigateWithFilters(
                    { ...filters, page: 1 },
                    { month: shiftMonthKey(calendarMonth, -1), cal: true }
                  )
                }
                aria-label="Previous calendar month"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="min-w-36 text-center text-sm font-semibold">
                {calendarTitle}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() =>
                  navigateWithFilters(
                    { ...filters, page: 1 },
                    { month: shiftMonthKey(calendarMonth, 1), cal: true }
                  )
                }
                aria-label="Next calendar month"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSelectSingleDate(todayIso)}
              >
                Today (IST)
              </Button>
              {singleSelectedDate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    navigateWithFilters(
                      { ...filters, from: "", to: "", page: 1 },
                      { month: getLocalMonthKey(), cal: true }
                    )
                  }
                >
                  All Month
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`blank-${idx}`} className="h-12" />;
                }
                const marker = dayMarkers[cell.iso];
                const selected = singleSelectedDate === cell.iso;
                const isToday = cell.iso === todayIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectSingleDate(cell.iso)}
                    className={`flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border text-xs transition-colors ${
                      selected
                        ? "border-emerald-600 bg-emerald-600 font-semibold text-white dark:bg-emerald-500 dark:text-slate-950"
                        : marker
                          ? "border-border bg-muted/40 font-medium hover:bg-muted"
                          : "border-transparent hover:bg-muted/30"
                    } ${isToday && !selected ? "ring-1 ring-emerald-500" : ""}`}
                  >
                    <span>{cell.day}</span>
                    {marker && (
                      <span className="mt-0.5 flex items-center gap-1">
                        {marker.income > 0 && (
                          <span
                            className={`size-1.5 rounded-full ${
                              selected ? "bg-white dark:bg-slate-950" : "bg-emerald-500"
                            }`}
                          />
                        )}
                        {marker.expenses > 0 && (
                          <span
                            className={`size-1.5 rounded-full ${
                              selected ? "bg-white dark:bg-slate-950" : "bg-rose-500"
                            }`}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {singleSelectedDate && selectedDayMarker && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() =>
                      handleSelectSingleDate(shiftIsoDay(singleSelectedDate, -1))
                    }
                    aria-label="Previous day"
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <div>
                    <p className="font-semibold">
                      {formatShortDate(singleSelectedDate)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {selectedDayMarker.count}{" "}
                      {selectedDayMarker.count === 1 ? "entry" : "entries"} recorded
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() =>
                      handleSelectSingleDate(shiftIsoDay(singleSelectedDate, 1))
                    }
                    aria-label="Next day"
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    +{formatCurrency(selectedDayMarker.income, currency)}
                  </span>
                  <span className="text-rose-600 dark:text-rose-400">
                    -{formatCurrency(selectedDayMarker.expenses, currency)}
                  </span>
                  <span>
                    Net:{" "}
                    {formatCurrency(
                      Math.round(
                        (selectedDayMarker.income -
                          selectedDayMarker.expenses) *
                          100
                      ) / 100,
                      currency
                    )}
                  </span>
                  {canCreate && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenCreate(singleSelectedDate)}
                    >
                      <Plus className="mr-1 size-3.5" />
                      Add on date
                    </Button>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer rounded p-1 hover:bg-emerald-500/20"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {(loadError || result.error) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{loadError ?? result.error}</span>
        </div>
      )}

      <Card>
        <CardHeader className="border-b border-border/60 pb-4">
          <form onSubmit={handleApplyFilters} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  aria-label="Search transactions"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search title, notes, payment..."
                  className="h-9 pl-8"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by type"
                  value={typeInput}
                  onChange={(e) => {
                    const nextType = e.target.value as
                      | "all"
                      | "income"
                      | "expense";
                    setTypeInput(nextType);
                    if (
                      categoryInput !== "all" &&
                      nextType !== "all" &&
                      !categories.some(
                        (c) => c.id === categoryInput && c.type === nextType
                      )
                    ) {
                      setCategoryInput("all");
                    }
                  }}
                  className={FILTER_SELECT_CLASS}
                >
                  <option value="all">All types</option>
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by category"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  className={FILTER_SELECT_CLASS}
                >
                  <option value="all">All categories</option>
                  {visibleCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <Input
                  type="date"
                  aria-label="From date"
                  value={fromInput}
                  onChange={(e) => setFromInput(e.target.value)}
                  className="h-9"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  type="date"
                  aria-label="To date"
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  className="h-9"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={isPending}
                  className="cursor-pointer gap-1.5"
                >
                  <Filter className="size-3.5" />
                  Apply filters
                </Button>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={handleResetFilters}
                    className="cursor-pointer gap-1.5 text-muted-foreground"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset
                  </Button>
                )}
              </div>

              {result.totalCount > 0 && (
                <p className="text-xs text-muted-foreground">
                  Showing {startItem}–{endItem} of {result.totalCount}
                </p>
              )}
            </div>
          </form>
        </CardHeader>

        <CardContent className="p-0">
          {result.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <ReceiptText className="size-5" />
              </div>
              <p className="mt-3 text-base font-medium text-foreground">
                {hasActiveFilters
                  ? "No transactions match your filters"
                  : "No transactions recorded yet"}
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                {hasActiveFilters
                  ? "Try adjusting your search query, type, category, or date range."
                  : "Add your first income or expense transaction to start tracking cashflow."}
              </p>
              <div className="mt-4">
                {hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleResetFilters}
                    className="cursor-pointer gap-1.5"
                  >
                    <RotateCcw className="size-3.5" />
                    Clear filters
                  </Button>
                ) : (
                  canCreate && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleOpenCreate(singleSelectedDate ?? undefined)}
                      className="cursor-pointer gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
                    >
                      <Plus className="size-4" />
                      Add first transaction
                    </Button>
                  )
                )}
              </div>
            </div>
          ) : (
            <div className={isPending ? "opacity-60 transition-opacity" : ""}>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border/60 bg-muted/30 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Transaction</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Payment</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {result.items.map((tx) => {
                      const isIncome = tx.type === "income";
                      const editable = canMutateRow(tx);
                      return (
                        <tr
                          key={tx.id}
                          className="transition-colors hover:bg-muted/30"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ${
                                  isIncome
                                    ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                    : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                {isIncome ? (
                                  <ArrowDownLeft className="size-3.5" />
                                ) : (
                                  <ArrowUpRight className="size-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="font-medium text-foreground">
                                  {tx.title}
                                </p>
                                {tx.description && (
                                  <p className="line-clamp-1 text-xs text-muted-foreground">
                                    {tx.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background px-2.5 py-0.5 text-xs">
                              <span
                                className="size-2 rounded-full"
                                style={{
                                  backgroundColor:
                                    tx.category?.color ?? "#71717a",
                                }}
                              />
                              {tx.category?.name ?? "Uncategorized"}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                            {formatShortDate(tx.transaction_date)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                            {getPaymentMethodLabel(tx.payment_method)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums ${
                              isIncome
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-foreground"
                            }`}
                          >
                            {isIncome ? "+" : "-"}
                            {formatCurrency(
                              tx.amount,
                              tx.currency || currency
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {tx.receipt_path && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() =>
                                    handleViewReceipt(tx.receipt_path!)
                                  }
                                  aria-label={`View receipt for ${tx.title}`}
                                  title="View receipt"
                                  className="cursor-pointer text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                                >
                                  <Paperclip className="size-3.5" />
                                </Button>
                              )}
                              {editable ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={() => handleOpenEdit(tx)}
                                    aria-label={`Edit ${tx.title}`}
                                    className="cursor-pointer text-muted-foreground hover:text-foreground"
                                  >
                                    <Pencil className="size-3.5" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={() => setDeletingTx(tx)}
                                    aria-label={`Delete ${tx.title}`}
                                    className="cursor-pointer text-muted-foreground hover:text-destructive"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  View only
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-border/60 md:hidden">
                {result.items.map((tx) => {
                  const isIncome = tx.type === "income";
                  const editable = canMutateRow(tx);
                  return (
                    <div key={tx.id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">
                            {tx.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="size-2 rounded-full"
                                style={{
                                  backgroundColor:
                                    tx.category?.color ?? "#71717a",
                                }}
                              />
                              {tx.category?.name ?? "Uncategorized"}
                            </span>
                            <span>·</span>
                            <span>{formatShortDate(tx.transaction_date)}</span>
                            {tx.payment_method && (
                              <>
                                <span>·</span>
                                <span>
                                  {getPaymentMethodLabel(tx.payment_method)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <p
                          className={`shrink-0 text-sm font-semibold tabular-nums ${
                            isIncome
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-foreground"
                          }`}
                        >
                          {isIncome ? "+" : "-"}
                          {formatCurrency(tx.amount, tx.currency || currency)}
                        </p>
                      </div>

                      {tx.description && (
                        <p className="text-xs text-muted-foreground">
                          {tx.description}
                        </p>
                      )}

                      {(editable || tx.receipt_path) && (
                        <div className="flex justify-end gap-2 pt-1">
                          {tx.receipt_path && (
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() =>
                                handleViewReceipt(tx.receipt_path!)
                              }
                              className="cursor-pointer gap-1 text-emerald-600 dark:text-emerald-400"
                            >
                              <Paperclip className="size-3" />
                              Receipt
                            </Button>
                          )}
                          {editable && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => handleOpenEdit(tx)}
                                className="cursor-pointer gap-1"
                              >
                                <Pencil className="size-3" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setDeletingTx(tx)}
                                className="cursor-pointer gap-1 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="size-3" />
                                Delete
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>

        {result.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border/60 px-4 py-3 text-xs">
            <span className="text-muted-foreground">
              Page {result.page} of {result.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={result.page <= 1 || isPending}
                onClick={() =>
                  navigateWithFilters({ ...filters, page: result.page - 1 })
                }
                className="cursor-pointer gap-1"
              >
                <ChevronLeft className="size-4" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={result.page >= result.totalPages || isPending}
                onClick={() =>
                  navigateWithFilters({ ...filters, page: result.page + 1 })
                }
                className="cursor-pointer gap-1"
              >
                Next
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <TransactionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        transaction={editingTx}
        defaultDate={defaultNewDate}
        categories={categories}
        currency={currency}
        workspaceId={workspaceId}
        currentUserId={currentUserId}
        onSuccess={(msg) => setStatusMessage(msg)}
      />

      <DeleteTransactionDialog
        transaction={deletingTx}
        currency={currency}
        onOpenChange={(open) => {
          if (!open) setDeletingTx(null);
        }}
        onSuccess={(msg) => setStatusMessage(msg)}
      />
    </div>
  );
}
