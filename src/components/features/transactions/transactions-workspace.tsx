"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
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
import type {
  PaginatedTransactionsResult,
  TransactionListItem,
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
  currency: string;
  workspaceId: string;
  currentUserId: string;
  workspaceRole: WorkspaceRole;
  loadError: string | null;
}

const FILTER_SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-sm text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:[color-scheme:dark] [&_option]:bg-popover [&_option]:text-popover-foreground";

function getPaymentMethodLabel(value: string | null): string {
  if (!value) return "—";
  const match = PAYMENT_METHOD_OPTIONS.find((opt) => opt.value === value);
  return match ? match.label : value;
}

function buildFilterUrl(next: TransactionFilters): string {
  const params = new URLSearchParams();
  if (next.q.trim()) params.set("q", next.q.trim());
  if (next.type !== "all") params.set("type", next.type);
  if (next.categoryId !== "all") params.set("categoryId", next.categoryId);
  if (next.from) params.set("from", next.from);
  if (next.to) params.set("to", next.to);
  if (next.page > 1) params.set("page", String(next.page));

  const query = params.toString();
  return query ? `/transactions?${query}` : "/transactions";
}

export function TransactionsWorkspace({
  result,
  categories,
  filters,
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

  function navigateWithFilters(next: TransactionFilters) {
    startTransition(() => {
      router.push(buildFilterUrl(next));
    });
  }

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

  function handleOpenCreate() {
    setEditingTx(null);
    setFormOpen(true);
  }

  function handleOpenEdit(tx: TransactionListItem) {
    setEditingTx(tx);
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

        {canCreate && (
          <Button
            type="button"
            onClick={handleOpenCreate}
            className="h-10 cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Plus className="size-4" />
            Add transaction
          </Button>
        )}
      </div>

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
                      onClick={handleOpenCreate}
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
