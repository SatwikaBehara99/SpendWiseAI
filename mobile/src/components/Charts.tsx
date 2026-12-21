import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import type {
  CategoryBreakdownItem,
  MonthlyCashflowPoint,
} from "@shared/lib/finance/summary";
import type { AnalyticsMonthlyPoint } from "@shared/lib/finance/analytics-math";
import { useAppTheme } from "@/context/ThemeContext";
import { formatCurrency } from "@/lib/currency";
import { Card, EmptyState } from "@/components/ui";

function formatAxisCompact(val: number): string {
  if (val >= 100000) return `${Math.round(val / 10000) / 10}L`;
  if (val >= 1000) return `${Math.round(val / 100) / 10}k`;
  return String(Math.round(val));
}

export const MonthlyBarChartCard = React.memo(function MonthlyBarChartCard({
  data,
  hasData,
  currency,
}: {
  data: MonthlyCashflowPoint[];
  hasData: boolean;
  currency: string;
}) {
  const { theme } = useAppTheme();

  if (!hasData) {
    return (
      <EmptyState
        icon="bar-chart-outline"
        title="No monthly cashflow yet"
        description="Income and expense bars for the last 6 months appear automatically as you record entries."
      />
    );
  }

  const chartW = 310;
  const chartH = 160;
  const padLeft = 36;
  const padBottom = 24;
  const plotW = chartW - padLeft - 8;
  const plotH = chartH - padBottom - 12;

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.income, d.expenses])
  );
  const groupW = plotW / Math.max(data.length, 1);
  const barW = Math.min(14, Math.max(6, groupW * 0.28));

  return (
    <Card>
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.title, { color: theme.text }]}>
            Monthly Income vs Expenses
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Last 6 months comparison
          </Text>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: theme.income }]} />
            <Text style={[styles.legendText, { color: theme.textMuted }]}>
              Income
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: theme.expense }]} />
            <Text style={[styles.legendText, { color: theme.textMuted }]}>
              Expenses
            </Text>
          </View>
        </View>
      </View>

      <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
        {[0, 0.5, 1].map((ratio) => {
          const y = 12 + plotH * (1 - ratio);
          return (
            <G key={ratio}>
              <Line
                x1={padLeft}
                y1={y}
                x2={chartW - 6}
                y2={y}
                stroke={theme.border}
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <SvgText
                x={padLeft - 6}
                y={y + 3}
                fontSize={9}
                fill={theme.textMuted}
                textAnchor="end"
              >
                {formatAxisCompact(maxVal * ratio)}
              </SvgText>
            </G>
          );
        })}

        {data.map((point, index) => {
          const cx = padLeft + groupW * index + groupW / 2;
          const incH = Math.max(point.income > 0 ? 3 : 0, (point.income / maxVal) * plotH);
          const expH = Math.max(point.expenses > 0 ? 3 : 0, (point.expenses / maxVal) * plotH);
          const baseY = 12 + plotH;

          return (
            <G key={point.monthKey}>
              <Rect
                x={cx - barW - 2}
                y={baseY - incH}
                width={barW}
                height={incH}
                rx={3}
                fill={theme.income}
              />
              <Rect
                x={cx + 2}
                y={baseY - expH}
                width={barW}
                height={expH}
                rx={3}
                fill={theme.expense}
              />
              <SvgText
                x={cx}
                y={chartH - 6}
                fontSize={9.5}
                fill={theme.textMuted}
                textAnchor="middle"
              >
                {point.label}
              </SvgText>
            </G>
          );
        })}
      </Svg>

      <View style={styles.footerTotals}>
        {data.slice(-1).map((latest) => (
          <Text
            key={latest.monthKey}
            style={[styles.latestText, { color: theme.textMuted }]}
          >
            Latest ({latest.label}): +{formatCurrency(latest.income, currency)} / -
            {formatCurrency(latest.expenses, currency)}
          </Text>
        ))}
      </View>
    </Card>
  );
});

export const AnalyticsTrendCard = React.memo(function AnalyticsTrendCard({
  data,
  hasData,
}: {
  data: AnalyticsMonthlyPoint[];
  hasData: boolean;
}) {
  const { theme } = useAppTheme();

  if (!hasData || data.length === 0) {
    return (
      <EmptyState
        icon="trending-up-outline"
        title="No trend points yet"
        description="Add transactions or switch to a wider date window to view spending trends."
      />
    );
  }

  const chartW = 310;
  const chartH = 155;
  const padLeft = 36;
  const padBottom = 24;
  const plotW = chartW - padLeft - 10;
  const plotH = chartH - padBottom - 12;
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.income, d.expenses]));

  const buildPath = (key: "income" | "expenses") =>
    data
      .map((point, idx) => {
        const x =
          data.length === 1
            ? padLeft + plotW / 2
            : padLeft + (idx / (data.length - 1)) * plotW;
        const y = 12 + plotH - (point[key] / maxVal) * plotH;
        return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

  const labelStep = Math.max(1, Math.ceil(data.length / 6));

  return (
    <Card>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: theme.text }]}>
          Cashflow Trajectory
        </Text>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: theme.income }]} />
            <Text style={[styles.legendText, { color: theme.textMuted }]}>
              Income
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: theme.expense }]} />
            <Text style={[styles.legendText, { color: theme.textMuted }]}>
              Expenses
            </Text>
          </View>
        </View>
      </View>

      <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
        {[0, 0.5, 1].map((ratio) => {
          const y = 12 + plotH * (1 - ratio);
          return (
            <G key={ratio}>
              <Line
                x1={padLeft}
                y1={y}
                x2={chartW - 8}
                y2={y}
                stroke={theme.border}
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              <SvgText
                x={padLeft - 6}
                y={y + 3}
                fontSize={9}
                fill={theme.textMuted}
                textAnchor="end"
              >
                {formatAxisCompact(maxVal * ratio)}
              </SvgText>
            </G>
          );
        })}

        <Path
          d={buildPath("income")}
          fill="none"
          stroke={theme.income}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <Path
          d={buildPath("expenses")}
          fill="none"
          stroke={theme.expense}
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {data.map((point, idx) => {
          if (idx % labelStep !== 0 && idx !== data.length - 1) return null;
          const x =
            data.length === 1
              ? padLeft + plotW / 2
              : padLeft + (idx / (data.length - 1)) * plotW;
          return (
            <SvgText
              key={point.monthKey}
              x={x}
              y={chartH - 6}
              fontSize={9}
              fill={theme.textMuted}
              textAnchor="middle"
            >
              {point.label}
            </SvgText>
          );
        })}
      </Svg>
    </Card>
  );
});

export const CategoryBreakdownCard = React.memo(function CategoryBreakdownCard({
  title,
  items,
  currency,
}: {
  title: string;
  items: CategoryBreakdownItem[];
  currency: string;
}) {
  const { theme } = useAppTheme();

  return (
    <Card>
      <Text style={[styles.title, { color: theme.text, marginBottom: 12 }]}>
        {title}
      </Text>
      {items.length === 0 ? (
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          No expense entries recorded for this period yet.
        </Text>
      ) : (
        <View style={{ gap: 10 }}>
          {items.slice(0, 6).map((item) => (
            <View key={item.categoryId} style={{ gap: 4 }}>
              <View style={styles.catRow}>
                <View style={styles.catLabelWrap}>
                  <View
                    style={[styles.dot, { backgroundColor: item.color }]}
                  />
                  <Text
                    numberOfLines={1}
                    style={[styles.catName, { color: theme.text }]}
                  >
                    {item.name}
                  </Text>
                </View>
                <Text style={[styles.catVal, { color: theme.text }]}>
                  {formatCurrency(item.amount, currency)} ({Math.round(item.percentage)}%)
                </Text>
              </View>
              <View
                style={[styles.track, { backgroundColor: theme.surfaceMuted }]}
              >
                <View
                  style={[
                    styles.fill,
                    {
                      backgroundColor: item.color,
                      width: `${Math.min(100, Math.max(4, item.percentage))}%`,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
});

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: "row",
    gap: 10,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendText: {
    fontSize: 11,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  footerTotals: {
    marginTop: 6,
    alignItems: "center",
  },
  latestText: {
    fontSize: 11,
  },
  catRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  catLabelWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  catName: {
    fontSize: 13,
    fontWeight: "600",
  },
  catVal: {
    fontSize: 12,
    fontWeight: "600",
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 4,
  },
});
