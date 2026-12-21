"use client";

import { TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { formatCurrency } from "@/lib/utils";
import type { AnalyticsMonthlyPoint } from "@/lib/finance/analytics-math";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AnalyticsTrendChartProps {
  data: AnalyticsMonthlyPoint[];
  hasData: boolean;
  currency: string;
}

function TrendTooltip({
  active,
  payload,
  currency,
}: Partial<Pick<TooltipContentProps, "active" | "payload">> & {
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload as AnalyticsMonthlyPoint | undefined;
  if (!point) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1.5 font-semibold text-foreground">{point.fullLabel}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-500" />
            Income
          </span>
          <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatCurrency(point.income, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full bg-rose-500" />
            Expenses
          </span>
          <span className="font-medium tabular-nums text-rose-600 dark:text-rose-400">
            {formatCurrency(point.expenses, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-1">
          <span className="text-muted-foreground">Net savings</span>
          <span className="font-semibold tabular-nums text-foreground">
            {formatCurrency(point.net, currency)}
            {point.savingsRatePct !== null ? ` (${point.savingsRatePct}%)` : ""}
          </span>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsTrendChart({
  data,
  hasData,
  currency,
}: AnalyticsTrendChartProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Cashflow & Savings Trend</CardTitle>
          <CardDescription>
            Monthly income vs expenses trajectory across the selected period
          </CardDescription>
        </div>
        {hasData && (
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-emerald-500" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-rose-500" />
              Expenses
            </span>
          </div>
        )}
      </CardHeader>

      <CardContent className="flex-1">
        {!hasData ? (
          <div className="flex h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <TrendingUp className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              No transactions in this period
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Try expanding the date range or recording income and expense transactions to plot cashflow trends.
            </p>
          </div>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 640, height: 280 }}
            >
              <AreaChart
                data={data}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  tickFormatter={(value: number) =>
                    value >= 1000 ? `${Math.round(value / 100) / 10}k` : `${value}`
                  }
                />
                <Tooltip
                  content={(props) => (
                    <TrendTooltip
                      active={props.active}
                      payload={props.payload}
                      currency={currency}
                    />
                  )}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#incomeGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#expenseGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
