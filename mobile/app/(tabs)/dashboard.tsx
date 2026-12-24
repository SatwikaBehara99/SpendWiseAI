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
import { Ionicons } from "@expo/vector-icons";
import type { FinancialDashboardSummary } from "@shared/lib/finance/summary";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { formatCurrency, formatShortDate } from "@/lib/currency";
import { fetchDashboardSummary } from "@/lib/finance";
import {
  BadgePill,
  Card,
  EmptyState,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";
import {
  CategoryBreakdownCard,
  MonthlyBarChartCard,
} from "@/components/Charts";

export default function DashboardScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, workspaces, switchWorkspace, currency } = useAuth();
  const router = useRouter();

  const [summary, setSummary] = React.useState<FinancialDashboardSummary | null>(
    null
  );
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const load = React.useCallback(
    async (isRefresh = false) => {
      if (!activeWorkspace) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const res = await fetchDashboardSummary(activeWorkspace.id);
        setSummary(res);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Unable to load dashboard."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeWorkspace]
  );

  useFocusEffect(
    React.useCallback(() => {
      void load(false);
    }, [load])
  );

  if (!activeWorkspace) {
    return (
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { backgroundColor: theme.background },
        ]}
      >
        <EmptyState
          icon="wallet-outline"
          title="No workspace active"
          description="Open Settings to inspect your profile or join a family workspace."
          actionLabel="Open Settings"
          onAction={() => router.push("/settings")}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => load(true)}
          tintColor={theme.primary}
        />
      }
    >
      <View style={styles.workspaceBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.wsChipsRow}>
            {workspaces.map((ws) => {
              const selected = ws.id === activeWorkspace.id;
              return (
                <Pressable
                  key={ws.id}
                  onPress={() => switchWorkspace(ws.id)}
                  style={[
                    styles.wsChip,
                    {
                      backgroundColor: selected
                        ? theme.primary
                        : theme.surface,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: selected ? theme.primaryText : theme.text,
                    }}
                  >
                    {ws.name} ({ws.type})
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}

      <View style={styles.quickRow}>
        {activeWorkspace.role !== "viewer" ? (
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Add Entry"
              icon="add-circle-outline"
              onPress={() => router.push("/transaction-form")}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label="AI Insights"
            variant="outline"
            icon="sparkles-outline"
            onPress={() => router.push("/insights")}
          />
        </View>
      </View>

      {loading && !summary ? (
        <View style={{ gap: 12 }}>
          <SkeletonBlock height={98} />
          <SkeletonBlock height={98} />
          <SkeletonBlock height={210} />
          <SkeletonBlock height={170} />
        </View>
      ) : summary ? (
        <>
          <Pressable onPress={() => router.push("/(tabs)/budgets")}>
            <Card
              style={{
                borderColor: summary.monthlyPlan.isOverBudget
                  ? theme.expense
                  : theme.primary,
              }}
            >
              <View style={styles.sectionHead}>
                <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                  Available Budget ({summary.currentMonthLabel})
                </Text>
                <BadgePill
                  label={
                    !summary.monthlyPlan.hasOverallBudget
                      ? "Budget Not Set"
                      : summary.monthlyPlan.isOverBudget
                        ? "Over Budget"
                        : "Spendable"
                  }
                  tone={
                    !summary.monthlyPlan.hasOverallBudget
                      ? "neutral"
                      : summary.monthlyPlan.isOverBudget
                        ? "expense"
                        : "income"
                  }
                />
              </View>
              {summary.monthlyPlan.hasOverallBudget &&
              summary.monthlyPlan.availableBudget !== null ? (
                <>
                  <Text
                    style={{
                      fontSize: 26,
                      fontWeight: "800",
                      color: summary.monthlyPlan.isOverBudget
                        ? theme.expense
                        : theme.income,
                    }}
                  >
                    {formatCurrency(summary.monthlyPlan.availableBudget, currency)}
                  </Text>
                  <Text style={[styles.kpiFoot, { color: theme.textMuted }]}>
                    {summary.monthlyPlan.isOverBudget
                      ? `Over budget by ${formatCurrency(summary.monthlyPlan.overBudgetAmount, currency)} · Budget ${formatCurrency(summary.monthlyPlan.monthlyBudgetLimit ?? 0, currency)} − Expenses ${formatCurrency(summary.monthlyExpenses, currency)}`
                      : `Monthly Budget ${formatCurrency(summary.monthlyPlan.monthlyBudgetLimit ?? 0, currency)} − Expenses ${formatCurrency(summary.monthlyExpenses, currency)}`}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={{ fontSize: 22, fontWeight: "800", color: theme.text }}>
                    Not set
                  </Text>
                  <Text style={[styles.kpiFoot, { color: theme.primary }]}>
                    Tap to set your Overall Monthly Budget in Budgets
                  </Text>
                </>
              )}
            </Card>
          </Pressable>

          {summary.monthlyPlan.isOverBudget ? (
            <StatusBanner
              kind="error"
              message={`Monthly expenses exceeded your ${formatCurrency(summary.monthlyPlan.monthlyBudgetLimit ?? 0, currency)} budget by ${formatCurrency(summary.monthlyPlan.overBudgetAmount, currency)}.`}
            />
          ) : null}

          {summary.monthlyPlan.hasBudgetShortfall ? (
            <StatusBanner
              kind="error"
              message={`Budget shortfall: your ${formatCurrency(summary.monthlyPlan.monthlyBudgetLimit ?? 0, currency)} budget exceeds this month's ${formatCurrency(summary.monthlyIncome, currency)} income by ${formatCurrency(summary.monthlyPlan.budgetShortfallAmount, currency)}.`}
            />
          ) : null}

          <View style={styles.kpiGrid}>
            <Card style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                Total Monthly Income
              </Text>
              <Text style={[styles.kpiValue, { color: theme.income }]}>
                {formatCurrency(summary.monthlyIncome, currency)}
              </Text>
              <Text style={[styles.kpiFoot, { color: theme.textMuted }]}>
                All-time: {formatCurrency(summary.totalIncome, currency)}
              </Text>
            </Card>

            <Card style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                Monthly Budget
              </Text>
              <Text style={[styles.kpiValue, { color: theme.text }]}>
                {summary.monthlyPlan.hasOverallBudget &&
                summary.monthlyPlan.monthlyBudgetLimit !== null
                  ? formatCurrency(summary.monthlyPlan.monthlyBudgetLimit, currency)
                  : "Not set"}
              </Text>
              <Text style={[styles.kpiFoot, { color: theme.textMuted }]}>
                Spending cap only
              </Text>
            </Card>

            <Card style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                Total Monthly Expenses
              </Text>
              <Text style={[styles.kpiValue, { color: theme.expense }]}>
                {formatCurrency(summary.monthlyExpenses, currency)}
              </Text>
              <Text style={[styles.kpiFoot, { color: theme.textMuted }]}>
                All-time: {formatCurrency(summary.totalExpenses, currency)}
              </Text>
            </Card>

            <Card style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                {summary.monthlyPlan.hasBudgetShortfall
                  ? "Budget Shortfall"
                  : summary.monthlyPlan.hasOverallBudget
                    ? "Reserved Savings"
                    : "Monthly Net"}
              </Text>
              <Text
                style={[
                  styles.kpiValue,
                  {
                    color: summary.monthlyPlan.hasOverallBudget
                      ? summary.monthlyPlan.hasBudgetShortfall
                        ? theme.expense
                        : theme.primary
                      : summary.monthlySavings >= 0
                        ? theme.income
                        : theme.expense,
                  },
                ]}
              >
                {summary.monthlyPlan.hasOverallBudget &&
                summary.monthlyPlan.reservedSavings !== null
                  ? formatCurrency(summary.monthlyPlan.reservedSavings, currency)
                  : formatCurrency(summary.monthlySavings, currency)}
              </Text>
              <Text style={[styles.kpiFoot, { color: theme.textMuted }]}>
                {summary.monthlyPlan.hasOverallBudget
                  ? summary.monthlyPlan.hasBudgetShortfall
                    ? `Short by ${formatCurrency(summary.monthlyPlan.budgetShortfallAmount, currency)}`
                    : "Income − Monthly Budget"
                  : `All-time net: ${formatCurrency(summary.totalBalance, currency)}`}
              </Text>
            </Card>
          </View>

          <MonthlyBarChartCard
            data={summary.monthlySeries}
            hasData={summary.hasCashflowData}
            currency={currency}
          />

          <CategoryBreakdownCard
            title={`Expense Breakdown (${summary.currentMonthLabel})`}
            items={
              summary.expenseByCategoryCurrentMonth.length > 0
                ? summary.expenseByCategoryCurrentMonth
                : summary.expenseByCategoryAllTime
            }
            currency={currency}
          />

          <Card>
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                Recent Transactions
              </Text>
              <Pressable onPress={() => router.push("/(tabs)/transactions")}>
                <Text style={{ color: theme.primary, fontSize: 13, fontWeight: "600" }}>
                  See all
                </Text>
              </Pressable>
            </View>

            {summary.recentTransactions.length === 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                No transactions recorded yet. Tap Add Entry above to begin.
              </Text>
            ) : (
              <View style={{ gap: 10 }}>
                {summary.recentTransactions.map((tx) => (
                  <View
                    key={tx.id}
                    style={[
                      styles.txRow,
                      { borderBottomColor: theme.border },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text
                        numberOfLines={1}
                        style={[styles.txTitle, { color: theme.text }]}
                      >
                        {tx.description}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {tx.category?.name ?? "Uncategorized"} ·{" "}
                        {formatShortDate(tx.transaction_date)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "700",
                        color:
                          tx.type === "income" ? theme.income : theme.expense,
                      }}
                    >
                      {tx.type === "income" ? "+" : "-"}
                      {formatCurrency(tx.amount, currency)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Card>

          <View style={styles.shortcutsGrid}>
            <Pressable
              onPress={() => router.push("/bills")}
              style={[
                styles.shortcutCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={20}
                color={theme.primary}
              />
              <Text style={[styles.shortcutLabel, { color: theme.text }]}>
                Bills
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/categories")}
              style={[
                styles.shortcutCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Ionicons
                name="pricetag-outline"
                size={20}
                color={theme.primary}
              />
              <Text style={[styles.shortcutLabel, { color: theme.text }]}>
                Categories
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/settings")}
              style={[
                styles.shortcutCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Ionicons
                name="people-outline"
                size={20}
                color={theme.primary}
              />
              <Text style={[styles.shortcutLabel, { color: theme.text }]}>
                Family
              </Text>
              <BadgePill label={activeWorkspace.role} />
            </Pressable>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  workspaceBar: { marginBottom: 2 },
  wsChipsRow: { flexDirection: "row", gap: 8 },
  wsChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  kpiCard: {
    width: "48.4%",
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: "700",
    marginTop: 6,
  },
  kpiFoot: {
    fontSize: 11,
    marginTop: 4,
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  txRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  txTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  shortcutsGrid: {
    flexDirection: "row",
    gap: 10,
  },
  shortcutCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    gap: 6,
  },
  shortcutLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
});
