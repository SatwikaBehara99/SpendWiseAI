"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Trash2 } from "lucide-react";
import { deleteTransactionAction } from "@/lib/finance/actions";
import type { TransactionListItem } from "@/lib/finance/transactions";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface DeleteTransactionDialogProps {
  transaction: TransactionListItem | null;
  currency: string;
  onOpenChange: (open: boolean) => void;
  onSuccess: (message: string) => void;
}

export function DeleteTransactionDialog({
  transaction,
  currency,
  onOpenChange,
  onSuccess,
}: DeleteTransactionDialogProps) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleConfirmDelete() {
    if (!transaction) return;

    setErrorMessage(null);
    setIsDeleting(true);

    try {
      const result = await deleteTransactionAction(transaction.id);
      if (!result.success) {
        setErrorMessage(result.message ?? "Could not delete transaction.");
        return;
      }

      onSuccess(result.message ?? "Transaction deleted.");
      onOpenChange(false);
      router.refresh();
    } catch {
      setErrorMessage("Unable to delete transaction right now. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Dialog
      open={Boolean(transaction)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setErrorMessage(null);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete transaction?</DialogTitle>
          <DialogDescription>
            This action permanently removes the selected transaction and recalculates your workspace totals.
          </DialogDescription>
        </DialogHeader>

        {transaction && (
          <div className="rounded-lg border border-border/80 bg-muted/40 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                {transaction.title}
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                {transaction.type === "income" ? "+" : "-"}
                {formatCurrency(
                  transaction.amount,
                  transaction.currency || currency
                )}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatShortDate(transaction.transaction_date)}
              {transaction.category ? ` · ${transaction.category.name}` : ""}
            </p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isDeleting}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
            className="cursor-pointer gap-1.5"
          >
            {isDeleting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="size-4" />
                Delete transaction
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
