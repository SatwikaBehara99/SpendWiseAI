"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  createTransactionAction,
  getReceiptSignedUrlAction,
  updateTransactionAction,
} from "@/lib/finance/actions";
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  buildReceiptStoragePath,
  MAX_RECEIPT_BYTES,
} from "@/lib/finance/receipts";
import type {
  TransactionListItem,
  WorkspaceCategoryOption,
} from "@/lib/finance/transactions";
import {
  PAYMENT_METHOD_OPTIONS,
  transactionSchema,
} from "@/lib/validations/transaction";
import { getLocalIsoDate } from "@/lib/finance/summary";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface TransactionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: TransactionListItem | null;
  defaultDate?: string;
  categories: WorkspaceCategoryOption[];
  currency: string;
  workspaceId: string;
  currentUserId: string;
  onSuccess: (message: string) => void;
}

const SELECT_CLASS_NAME =
  "h-10 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-sm text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 dark:[color-scheme:dark] [&_option]:bg-popover [&_option]:text-popover-foreground";

function getTodayIsoDate(): string {
  return getLocalIsoDate();
}

function TransactionFormBody({
  transaction,
  defaultDate,
  categories,
  currency,
  workspaceId,
  currentUserId,
  onClose,
  onSuccess,
}: {
  transaction: TransactionListItem | null;
  defaultDate?: string;
  categories: WorkspaceCategoryOption[];
  currency: string;
  workspaceId: string;
  currentUserId: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const router = useRouter();
  const isEditing = Boolean(transaction);

  const [type, setType] = React.useState<"income" | "expense">(
    transaction?.type ?? "expense"
  );
  const [title, setTitle] = React.useState(transaction?.title ?? "");
  const [amount, setAmount] = React.useState(
    transaction ? String(transaction.amount) : ""
  );
  const [categoryId, setCategoryId] = React.useState(
    transaction?.category_id ?? ""
  );
  const [transactionDate, setTransactionDate] = React.useState(
    transaction?.transaction_date ?? defaultDate ?? getTodayIsoDate()
  );
  const [paymentMethod, setPaymentMethod] = React.useState(
    transaction?.payment_method ?? "card"
  );
  const [description, setDescription] = React.useState(
    transaction?.description ?? ""
  );
  const [receiptPath, setReceiptPath] = React.useState<string | null>(
    transaction?.receipt_path ?? null
  );
  const [isUploadingReceipt, setIsUploadingReceipt] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<
    Record<string, string | undefined>
  >({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const matchingCategories = React.useMemo(
    () =>
      categories.filter(
        (c) => c.type === type && (!c.is_archived || c.id === categoryId)
      ),
    [categories, type, categoryId]
  );

  function handleTypeChange(nextType: "income" | "expense") {
    setType(nextType);
    setFieldErrors((prev) => ({ ...prev, type: undefined, categoryId: undefined }));
    if (categoryId) {
      const stillValid = categories.some(
        (c) => c.id === categoryId && c.type === nextType
      );
      if (!stillValid) {
        setCategoryId("");
      }
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const rawPayload = {
      title,
      amount,
      type,
      categoryId: categoryId || null,
      transactionDate,
      paymentMethod: paymentMethod || null,
      description: description || null,
      receiptPath,
    };

    const parsed = transactionSchema.safeParse(rawPayload);
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        title: flattened.title?.[0],
        amount: flattened.amount?.[0],
        type: flattened.type?.[0],
        categoryId: flattened.categoryId?.[0],
        transactionDate: flattened.transactionDate?.[0],
        paymentMethod: flattened.paymentMethod?.[0],
        description: flattened.description?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = transaction
        ? await updateTransactionAction(transaction.id, rawPayload)
        : await createTransactionAction(rawPayload);

      if (!result.success) {
        setFormError(result.message ?? "Could not save transaction.");
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        return;
      }

      onSuccess(
        result.message ??
          (isEditing ? "Transaction updated." : "Transaction added.")
      );
      onClose();
      router.refresh();
    } catch {
      setFormError("Unable to save transaction right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleReceiptFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setFormError(null);
    if (
      !ALLOWED_RECEIPT_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_RECEIPT_MIME_TYPES)[number]
      )
    ) {
      setFormError("Receipts must be JPEG, PNG, WebP, or PDF files.");
      return;
    }

    if (file.size > MAX_RECEIPT_BYTES) {
      setFormError("Receipt file must be 5 MB or smaller.");
      return;
    }

    setIsUploadingReceipt(true);
    try {
      const storagePath = buildReceiptStoragePath(
        workspaceId,
        currentUserId,
        file.name
      );
      const supabase = createClient();
      const { error } = await supabase.storage
        .from("receipts")
        .upload(storagePath, file, { upsert: false });

      if (error) {
        setFormError("Unable to upload receipt right now. Please try again.");
        return;
      }

      setReceiptPath(storagePath);
    } catch {
      setFormError("Receipt upload failed. Please try again.");
    } finally {
      setIsUploadingReceipt(false);
    }
  }

  async function handlePreviewReceipt() {
    if (!receiptPath) return;
    const res = await getReceiptSignedUrlAction(receiptPath);
    if (res.success && res.url) {
      window.open(res.url, "_blank", "noopener,noreferrer");
    } else {
      setFormError(res.message ?? "Could not open receipt preview.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label>Transaction type</Label>
        <div
          role="group"
          aria-label="Transaction type"
          className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-1"
        >
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleTypeChange("expense")}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              type === "expense"
                ? "bg-rose-600 text-white shadow-xs dark:bg-rose-500"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleTypeChange("income")}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              type === "income"
                ? "bg-emerald-600 text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Income
          </button>
        </div>
        {fieldErrors.type && (
          <p className="text-xs text-destructive">{fieldErrors.type}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="tx-title">Title</Label>
        <Input
          id="tx-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            type === "income"
              ? "e.g., Monthly Salary"
              : "e.g., Weekly Groceries"
          }
          aria-invalid={Boolean(fieldErrors.title)}
          disabled={isSubmitting}
          className="h-10"
          required
        />
        {fieldErrors.title && (
          <p className="text-xs text-destructive">{fieldErrors.title}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tx-amount">Amount ({currency})</Label>
          <Input
            id="tx-amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            aria-invalid={Boolean(fieldErrors.amount)}
            disabled={isSubmitting}
            className="h-10"
            required
          />
          {fieldErrors.amount && (
            <p className="text-xs text-destructive">{fieldErrors.amount}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-date">Date</Label>
          <Input
            id="tx-date"
            type="date"
            value={transactionDate}
            onChange={(e) => setTransactionDate(e.target.value)}
            aria-invalid={Boolean(fieldErrors.transactionDate)}
            disabled={isSubmitting}
            className="h-10"
            required
          />
          {fieldErrors.transactionDate && (
            <p className="text-xs text-destructive">
              {fieldErrors.transactionDate}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tx-category">Category</Label>
          <select
            id="tx-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-invalid={Boolean(fieldErrors.categoryId)}
            disabled={isSubmitting}
            className={SELECT_CLASS_NAME}
          >
            <option value="">Uncategorized</option>
            {matchingCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          {fieldErrors.categoryId && (
            <p className="text-xs text-destructive">{fieldErrors.categoryId}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-payment-method">Payment method</Label>
          <select
            id="tx-payment-method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            aria-invalid={Boolean(fieldErrors.paymentMethod)}
            disabled={isSubmitting}
            className={SELECT_CLASS_NAME}
          >
            <option value="">Not specified</option>
            {PAYMENT_METHOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {fieldErrors.paymentMethod && (
            <p className="text-xs text-destructive">
              {fieldErrors.paymentMethod}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="tx-description">Description (optional)</Label>
        <Textarea
          id="tx-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add notes, receipt context, or split details..."
          aria-invalid={Boolean(fieldErrors.description)}
          disabled={isSubmitting}
        />
        {fieldErrors.description && (
          <p className="text-xs text-destructive">{fieldErrors.description}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="tx-receipt">Receipt attachment (optional)</Label>
        {receiptPath ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
            <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
              <Paperclip className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="truncate">
                {receiptPath.split("/").pop() ?? "Attached receipt"}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handlePreviewReceipt}
                className="cursor-pointer gap-1"
              >
                <ExternalLink className="size-3" />
                View
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setReceiptPath(null)}
                aria-label="Remove receipt"
                className="cursor-pointer text-destructive hover:text-destructive"
              >
                <Trash2 className="size-3" />
              </Button>
            </div>
          </div>
        ) : (
          <label
            htmlFor="tx-receipt"
            className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
          >
            {isUploadingReceipt ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                <span>Uploading receipt...</span>
              </>
            ) : (
              <>
                <Upload className="size-3.5" />
                <span>Upload JPEG, PNG, WebP, or PDF (max 5 MB)</span>
              </>
            )}
            <input
              id="tx-receipt"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={isSubmitting || isUploadingReceipt}
              onChange={handleReceiptFileChange}
              className="sr-only"
            />
          </label>
        )}
      </div>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isSubmitting}
          className="cursor-pointer"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting || isUploadingReceipt}
          className="cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Saving...
            </>
          ) : isEditing ? (
            "Save changes"
          ) : (
            "Add transaction"
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TransactionFormDialog({
  open,
  onOpenChange,
  transaction,
  defaultDate,
  categories,
  currency,
  workspaceId,
  currentUserId,
  onSuccess,
}: TransactionFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {transaction ? "Edit transaction" : "Add transaction"}
          </DialogTitle>
          <DialogDescription>
            {transaction
              ? "Update the transaction details below. Dashboard totals update automatically."
              : "Record a new income or expense entry in your active workspace."}
          </DialogDescription>
        </DialogHeader>

        {open && (
          <TransactionFormBody
            key={`${transaction?.id ?? "new"}-${defaultDate ?? "today"}`}
            transaction={transaction}
            defaultDate={defaultDate}
            categories={categories}
            currency={currency}
            workspaceId={workspaceId}
            currentUserId={currentUserId}
            onClose={() => onOpenChange(false)}
            onSuccess={onSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
