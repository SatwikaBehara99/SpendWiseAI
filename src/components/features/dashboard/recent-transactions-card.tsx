import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ReceiptText } from "lucide-react";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { DashboardTransactionItem } from "@/lib/finance/summary";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface RecentTransactionsCardProps {
  transactions: DashboardTransactionItem[];
  currency: string;
}

export function RecentTransactionsCard({
  transactions,
  currency,
}: RecentTransactionsCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle>Recent Transactions</CardTitle>
          <CardDescription>
            Latest income and expense activity in this workspace
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          {transactions.length > 0 && (
            <Badge variant="outline">Latest {transactions.length}</Badge>
          )}
          <Link
            href="/transactions"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "gap-1 text-xs",
            })}
          >
            View all
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </CardHeader>

      <CardContent>
        {transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-10 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ReceiptText className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              No transactions yet
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Once income or expenses are recorded in your workspace, recent activity will appear here automatically.
            </p>
            <Link
              href="/transactions"
              className={buttonVariants({
                size: "sm",
                className:
                  "mt-4 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400",
              })}
            >
              Add transaction
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {transactions.map((tx) => {
              const isIncome = tx.type === "income";
              const categoryColor = tx.category?.color ?? "#71717a";
              const categoryName = tx.category?.name ?? "Uncategorized";

              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                        isIncome
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="size-4" />
                      ) : (
                        <ArrowUpRight className="size-4" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {tx.description}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: categoryColor }}
                          />
                          {categoryName}
                        </span>
                        {tx.merchant && (
                          <>
                            <span>·</span>
                            <span className="truncate">{tx.merchant}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{formatShortDate(tx.transaction_date)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-semibold tabular-nums ${
                        isIncome
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-foreground"
                      }`}
                    >
                      {isIncome ? "+" : "-"}
                      {formatCurrency(tx.amount, tx.currency || currency)}
                    </p>
                    {tx.payment_method && (
                      <p className="text-[11px] capitalize text-muted-foreground">
                        {tx.payment_method}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
