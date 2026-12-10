"use client";

import * as React from "react";
import { PieChart as PieChartIcon } from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
} from "recharts";
import { formatCurrency } from "@/lib/utils";
import type { CategoryBreakdownItem } from "@/lib/finance/summary";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ExpenseCategoryChartProps {
  currentMonthData: CategoryBreakdownItem[];
  allTimeData: CategoryBreakdownItem[];
  currentMonthLabel: string;
  currency: string;
}

function CategoryTooltip({
  active,
  payload,
  currency,
}: Partial<Pick<TooltipContentProps, "active" | "payload">> & {
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const item = payload[0]?.payload as CategoryBreakdownItem | undefined;
  if (!item) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <div className="flex items-center gap-2">
        <span
          className="size-2.5 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <span className="font-semibold text-foreground">{item.name}</span>
      </div>
      <p className="mt-1 tabular-nums text-foreground">
        {formatCurrency(item.amount, currency)} ({item.percentage}%)
      </p>
      <p className="text-[11px] text-muted-foreground">
        {item.count} transaction{item.count === 1 ? "" : "s"}
      </p>
    </div>
  );
}

export function ExpenseCategoryChart({
  currentMonthData,
  allTimeData,
  currentMonthLabel,
  currency,
}: ExpenseCategoryChartProps) {
  const [scope, setScope] = React.useState<"month" | "all">(
    currentMonthData.length > 0 || allTimeData.length === 0 ? "month" : "all"
  );

  const items = scope === "month" ? currentMonthData : allTimeData;

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>Expenses by Category</CardTitle>
          <CardDescription>
            {scope === "month" ? currentMonthLabel : "All-time workspace spending"}
          </CardDescription>
        </div>

        <div
          role="group"
          aria-label="Category timeframe"
          className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => setScope("month")}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
              scope === "month"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            This Month
          </button>
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
              scope === "all"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All Time
          </button>
        </div>
      </CardHeader>

      <CardContent className="flex-1">
        {items.length === 0 ? (
          <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <PieChartIcon className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              {scope === "month" && allTimeData.length > 0
                ? `No expenses in ${currentMonthLabel}`
                : "No expense breakdown yet"}
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              {scope === "month" && allTimeData.length > 0
                ? "Switch to All Time above to view earlier expense categories."
                : "Categorized expense totals will appear here once expenses are recorded."}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[190px_1fr] sm:items-center">
            <div className="h-[200px] w-full">
              <ResponsiveContainer
                width="100%"
                height="100%"
                initialDimension={{ width: 190, height: 200 }}
              >
                <PieChart>
                  <Pie
                    data={items}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {items.map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={(props) => (
                      <CategoryTooltip
                        active={props.active}
                        payload={props.payload}
                        currency={currency}
                      />
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="max-h-[240px] space-y-2.5 overflow-y-auto pr-1">
              {items.slice(0, 6).map((item) => (
                <div key={item.categoryId} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatCurrency(item.amount, currency)} · {item.percentage}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(2, item.percentage))}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              ))}
              {items.length > 6 && (
                <p className="pt-1 text-[11px] text-muted-foreground">
                  +{items.length - 6} more categor{items.length - 6 === 1 ? "y" : "ies"}
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
