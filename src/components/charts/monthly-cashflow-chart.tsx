"use client";

import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { formatCurrency } from "@/lib/utils";
import type { MonthlyCashflowPoint } from "@/lib/finance/summary";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface MonthlyCashflowChartProps {
  data: MonthlyCashflowPoint[];
  hasData: boolean;
  currency: string;
}

function CashflowTooltip({
  active,
  payload,
  currency,
}: Partial<Pick<TooltipContentProps, "active" | "payload">> & {
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload as MonthlyCashflowPoint | undefined;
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
          <span className="text-muted-foreground">Net</span>
          <span className="font-semibold tabular-nums text-foreground">
            {formatCurrency(point.net, currency)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function MonthlyCashflowChart({
  data,
  hasData,
  currency,
}: MonthlyCashflowChartProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Monthly Income vs Expenses</CardTitle>
          <CardDescription>
            Last 6 months cashflow comparison
          </CardDescription>
        </div>
        {hasData && (
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-emerald-500" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-rose-500" />
              Expenses
            </span>
          </div>
        )}
      </CardHeader>

      <CardContent className="flex-1">
        {!hasData ? (
          <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <BarChart3 className="size-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              No monthly cashflow data yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              Income and expense totals over the past 6 months will render here once transactions are added.
            </p>
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 480, height: 260 }}
            >
              <BarChart
                data={data}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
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
                  cursor={{ fill: "var(--muted)", opacity: 0.45 }}
                  content={(props) => (
                    <CashflowTooltip
                      active={props.active}
                      payload={props.payload}
                      currency={currency}
                    />
                  )}
                />
                <Bar
                  dataKey="income"
                  name="Income"
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="expenses"
                  name="Expenses"
                  fill="#f43f5e"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
