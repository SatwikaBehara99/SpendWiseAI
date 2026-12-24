import React from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type {
  AnalyticsRange,
  AnalyticsSummary,
} from "@shared/lib/finance/analytics-math";
import { isValidIsoDate } from "@shared/lib/validations/transaction";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { exportTransactionsCsv } from "@/lib/api";
import { formatCurrency, formatShortDate } from "@/lib/currency";
import { fetchAnalyticsSummary } from "@/lib/finance";
import {
  Card,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";
import {
  AnalyticsTrendCard,
  CategoryBreakdownCard,
} from "@/components/Charts";
import { TextInput } from "react-native";

const RANGES: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "3m", label: "3M" },
  { value: "6m", label: "6M" },
  { value: "12m", label: "12M" },
  { value: "all", label: "All" },
];

export default function AnalyticsScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, currency } = useAuth();
  const router = useRouter();

  const [range, setRange] = React.useState<AnalyticsRange>("6m");
  const [useCustomDates, setUseCustomDates] = React.useState(false);
  const [customFromInput, setCustomFromInput] = React.useState("");
  const [customToInput, setCustomToInput] = React.useState("");
  const [appliedFrom, setAppliedFrom] = React.useState<string | null>(null);
  const [appliedTo, setAppliedTo] = React.useState<string | null>(null);
  const [summary, setSummary] = React.useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAnalyticsSummary(
        activeWorkspace.id,
        range,
        useCustomDates ? { from: appliedFrom, to: appliedTo } : undefined
      );
      setSummary(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load analytics."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, range, useCustomDates, appliedFrom, appliedTo]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  async function handleExportCsv() {
    if (!activeWorkspace) return;
    setExporting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await exportTransactionsCsv({
        workspaceId: activeWorkspace.id,
        from: summary?.fromDate ?? null,
        to: summary?.toDate ?? null,
      });
      setStatusMsg("Transactions CSV exported.");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "CSV export failed."
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={load}
          tintColor={theme.primary}
        />
      }
    >
      <View style={styles.rangeRow}>
        {RANGES.map((opt) => {
          const active = !useCustomDates && range === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => {
                setUseCustomDates(false);
                setRange(opt.value);
              }}
              style={[
                styles.rangePill,
                {
                  backgroundColor: active ? theme.primary : theme.surface,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: active ? theme.primaryText : theme.text,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => setUseCustomDates((prev) => !prev)}
          style={[
            styles.rangePill,
            {
              backgroundColor: useCustomDates ? theme.primary : theme.surface,
              borderColor: useCustomDates ? theme.primary : theme.border,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: useCustomDates ? theme.primaryText : theme.text,
            }}
          >
            Dates
          </Text>
        </Pressable>
      </View>

      {useCustomDates ? (
        <Card style={{ gap: 8 }}>
          <Text style={{ fontSize: 12, fontWeight: "600", color: theme.text }}>
            Custom Date Range (YYYY-MM-DD)
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              value={customFromInput}
              onChangeText={setCustomFromInput}
              placeholder="From 2026-11-01"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.dateInput,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />
            <TextInput
              value={customToInput}
              onChangeText={setCustomToInput}
              placeholder="To 2026-12-31"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.dateInput,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />
          </View>
          <PrimaryButton
            label="Apply Date Range"
            variant="outline"
            onPress={() => {
              const fromTrim = customFromInput.trim();
              const toTrim = customToInput.trim();
              if (
                (fromTrim && !isValidIsoDate(fromTrim)) ||
                (toTrim && !isValidIsoDate(toTrim))
              ) {
                setErrorMsg("Enter valid YYYY-MM-DD dates for custom range.");
                return;
              }
              if (fromTrim && toTrim && fromTrim > toTrim) {
                setErrorMsg("'From' date must be on or before 'To' date.");
                return;
              }
              setErrorMsg(null);
              setAppliedFrom(fromTrim || null);
              setAppliedTo(toTrim || null);
            }}
          />
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label="Export CSV"
            variant="outline"
            icon="download-outline"
            loading={exporting}
            onPress={handleExportCsv}
          />
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label="AI Insights"
            icon="sparkles-outline"
            onPress={() => router.push("/insights")}
          />
        </View>
      </View>

      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
      {statusMsg ? <StatusBanner kind="success" message={statusMsg} /> : null}

      {loading && !summary ? (
        <View style={{ gap: 12 }}>
          <SkeletonBlock height={95} />
          <SkeletonBlock height={200} />
          <SkeletonBlock height={180} />
        </View>
      ) : summary ? (
        <>
          <View style={styles.kpiRow}>
            <Card style={styles.kpiHalf}>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Period Income
              </Text>
              <Text style={[styles.kpiVal, { color: theme.income }]}>
                {formatCurrency(summary.totalIncome, currency)}
              </Text>
            </Card>
            <Card style={styles.kpiHalf}>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Period Expenses
              </Text>
              <Text style={[styles.kpiVal, { color: theme.expense }]}>
                {formatCurrency(summary.totalExpenses, currency)}
              </Text>
            </Card>
            <Card style={styles.kpiHalf}>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Net Cashflow
              </Text>
              <Text style={[styles.kpiVal, { color: theme.text }]}>
                {formatCurrency(summary.netCashflow, currency)}
              </Text>
            </Card>
            <Card style={styles.kpiHalf}>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Savings Rate
              </Text>
              <Text style={[styles.kpiVal, { color: theme.primary }]}>
                {summary.savingsRatePct !== null
                  ? `${summary.savingsRatePct}%`
                  : "—"}
              </Text>
            </Card>
          </View>

          <AnalyticsTrendCard
            data={summary.monthlySeries}
            hasData={summary.transactionCount > 0}
          />

          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: theme.text }}>
              This Month vs. Last Month
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              {summary.monthComparison.currentMonthLabel} compared to{" "}
              {summary.monthComparison.previousMonthLabel}
            </Text>
            <View style={[styles.pmRow, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 13, color: theme.text }}>Income</Text>
              <Text style={{ fontSize: 13, fontWeight: "700", color: theme.income }}>
                {formatCurrency(summary.monthComparison.currentIncome, currency)} (vs{" "}
                {formatCurrency(summary.monthComparison.previousIncome, currency)})
              </Text>
            </View>
            <View style={[styles.pmRow, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 13, color: theme.text }}>Expenses</Text>
              <Text style={{ fontSize: 13, fontWeight: "700", color: theme.expense }}>
                {formatCurrency(summary.monthComparison.currentExpenses, currency)} (vs{" "}
                {formatCurrency(summary.monthComparison.previousExpenses, currency)})
              </Text>
            </View>
            <View style={[styles.pmRow, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 13, color: theme.text }}>
                Actual Net (Income − Expenses)
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color:
                    summary.monthComparison.currentSavings >= 0
                      ? theme.income
                      : theme.expense,
                }}
              >
                {formatCurrency(summary.monthComparison.currentSavings, currency)} (vs{" "}
                {formatCurrency(summary.monthComparison.previousSavings, currency)})
              </Text>
            </View>
            <View style={[styles.pmRow, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 13, color: theme.text }}>
                Available Budget
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: !summary.currentMonthBudgetPlan.hasOverallBudget
                    ? theme.textMuted
                    : summary.currentMonthBudgetPlan.isOverBudget
                      ? theme.expense
                      : theme.income,
                }}
              >
                {summary.currentMonthBudgetPlan.hasOverallBudget &&
                summary.currentMonthBudgetPlan.availableBudget !== null
                  ? formatCurrency(
                      summary.currentMonthBudgetPlan.availableBudget,
                      currency
                    )
                  : "Not set"}
              </Text>
            </View>
            <View style={[styles.pmRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
              <Text style={{ fontSize: 13, color: theme.text }}>
                {summary.currentMonthBudgetPlan.hasBudgetShortfall
                  ? "Budget Shortfall"
                  : "Reserved Savings"}
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: !summary.currentMonthBudgetPlan.hasOverallBudget
                    ? theme.textMuted
                    : summary.currentMonthBudgetPlan.hasBudgetShortfall
                      ? theme.expense
                      : theme.primary,
                }}
              >
                {summary.currentMonthBudgetPlan.hasOverallBudget &&
                summary.currentMonthBudgetPlan.reservedSavings !== null
                  ? formatCurrency(
                      summary.currentMonthBudgetPlan.reservedSavings,
                      currency
                    )
                  : "Not set"}
              </Text>
            </View>
          </Card>

          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: theme.text }}>
              Daily Totals (Recent Active Days)
            </Text>
            {summary.dailySeries.length === 0 ? (
              <Text style={{ fontSize: 13, color: theme.textMuted }}>
                No daily transaction activity in this range.
              </Text>
            ) : (
              summary.dailySeries.slice(0, 10).map((day) => (
                <View
                  key={day.date}
                  style={[styles.pmRow, { borderBottomColor: theme.border }]}
                >
                  <View>
                    <Text style={{ fontSize: 13, fontWeight: "600", color: theme.text }}>
                      {formatShortDate(day.date)}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textMuted }}>
                      {day.count} {day.count === 1 ? "entry" : "entries"}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    {day.income > 0 ? (
                      <Text style={{ fontSize: 12, fontWeight: "600", color: theme.income }}>
                        +{formatCurrency(day.income, currency)}
                      </Text>
                    ) : null}
                    {day.expenses > 0 ? (
                      <Text style={{ fontSize: 12, fontWeight: "600", color: theme.expense }}>
                        -{formatCurrency(day.expenses, currency)}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </Card>

          <CategoryBreakdownCard
            title="Top Spending Categories"
            items={summary.categoryBreakdown}
            currency={currency}
          />

          <Card>
            <Text
              style={{
                fontSize: 15,
                fontWeight: "700",
                color: theme.text,
                marginBottom: 10,
              }}
            >
              Payment Methods
            </Text>
            {summary.paymentMethods.length === 0 ? (
              <Text style={{ fontSize: 13, color: theme.textMuted }}>
                No payment method data in this range.
              </Text>
            ) : (
              <View style={{ gap: 10 }}>
                {summary.paymentMethods.map((pm) => (
                  <View
                    key={pm.method}
                    style={[
                      styles.pmRow,
                      { borderBottomColor: theme.border },
                    ]}
                  >
                    <View>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: "600",
                          color: theme.text,
                        }}
                      >
                        {pm.label}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textMuted }}>
                        {pm.count} entries ·{" "}
                        {Math.round(pm.percentageOfExpenses)}% of expenses
                      </Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: theme.expense }}>
                      -{formatCurrency(pm.expenseTotal, currency)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 24 },
  dateInput: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  rangeRow: { flexDirection: "row", gap: 8 },
  rangePill: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpiHalf: { width: "48.4%" },
  kpiVal: { fontSize: 17, fontWeight: "700", marginTop: 4 },
  pmRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
