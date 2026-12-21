"use client";

import dynamic from "next/dynamic";

function ChartSkeleton({ heightClass = "h-[350px]" }: { heightClass?: string }) {
  return (
    <div
      className={`${heightClass} w-full animate-pulse rounded-xl border border-border/60 bg-muted/50`}
    />
  );
}

export const LazyMonthlyCashflowChart = dynamic(
  () =>
    import("@/components/charts/monthly-cashflow-chart").then(
      (mod) => mod.MonthlyCashflowChart
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton />,
  }
);

export const LazyExpenseCategoryChart = dynamic(
  () =>
    import("@/components/charts/expense-category-chart").then(
      (mod) => mod.ExpenseCategoryChart
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton />,
  }
);

export const LazyAnalyticsTrendChart = dynamic(
  () =>
    import("@/components/charts/analytics-trend-chart").then(
      (mod) => mod.AnalyticsTrendChart
    ),
  {
    ssr: false,
    loading: () => <ChartSkeleton heightClass="h-[370px]" />,
  }
);

