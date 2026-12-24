import React from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { BudgetItemProgress } from "@shared/lib/finance/budgets-math";
import {
  getLocalMonthKey,
  type MonthlyBudgetPlanSummary,
} from "@shared/lib/finance/summary";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { formatCurrency } from "@/lib/currency";
import {
  deleteWorkspaceBudget,
  fetchWorkspaceBudgets,
  fetchWorkspaceCategories,
  upsertWorkspaceBudget,
  type MobileCategoryOption,
} from "@/lib/finance";
import {
  BadgePill,
  Card,
  EmptyState,
  InputField,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";

function currentMonthPrefix(): string {
  return getLocalMonthKey();
}

export default function BudgetsScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, user, currency } = useAuth();

  const [month, setMonth] = React.useState(currentMonthPrefix());
  const [overallBudget, setOverallBudget] =
    React.useState<BudgetItemProgress | null>(null);
  const [categoryBudgets, setCategoryBudgets] = React.useState<
    BudgetItemProgress[]
  >([]);
  const [totalSpent, setTotalSpent] = React.useState(0);
  const [monthlyPlan, setMonthlyPlan] =
    React.useState<MonthlyBudgetPlanSummary | null>(null);
  const [categories, setCategories] = React.useState<MobileCategoryOption[]>(
    []
  );

  const [selectedCatId, setSelectedCatId] = React.useState<string | null>(null);
  const [limitAmount, setLimitAmount] = React.useState("");
  const [thresholdPct, setThresholdPct] = React.useState("80");
  const scrollRef = React.useRef<ScrollView>(null);

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  const existingBudgetForTarget = React.useMemo(() => {
    if (selectedCatId === null) {
      return overallBudget;
    }
    return (
      categoryBudgets.find((b) => b.category_id === selectedCatId) ?? null
    );
  }, [selectedCatId, overallBudget, categoryBudgets]);

  React.useEffect(() => {
    if (existingBudgetForTarget) {
      setLimitAmount(String(existingBudgetForTarget.limit_amount));
      setThresholdPct(String(existingBudgetForTarget.alert_threshold_pct));
    } else {
      setLimitAmount("");
      setThresholdPct("80");
    }
  }, [existingBudgetForTarget]);

  const load = React.useCallback(async () => {
    if (!activeWorkspace) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [budgetRes, cats] = await Promise.all([
        fetchWorkspaceBudgets(activeWorkspace.id, month),
        fetchWorkspaceCategories(activeWorkspace.id),
      ]);
      setOverallBudget(budgetRes.overallBudget);
      setCategoryBudgets(budgetRes.categoryBudgets);
      setTotalSpent(budgetRes.totalMonthlySpent);
      setMonthlyPlan(budgetRes.monthlyPlan);
      setCategories(
        cats.filter((c) => c.type === "expense" && !c.is_archived)
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load budgets."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace, month]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  function shiftMonth(delta: number) {
    const [y, m] = month.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(next.toISOString().slice(0, 7));
  }

  function handleSelectBudgetForEdit(item: BudgetItemProgress) {
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedCatId(item.category_id);
    setLimitAmount(String(item.limit_amount));
    setThresholdPct(String(item.alert_threshold_pct));
    scrollRef.current?.scrollToEnd({ animated: true });
  }

  async function handleSaveBudget() {
    if (!activeWorkspace || !user || saving) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const parsedLimit = Number(limitAmount);
    const parsedThreshold = Number(thresholdPct) || 80;
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      setErrorMsg("Enter a valid positive INR limit.");
      return;
    }

    setSaving(true);
    try {
      const result = await upsertWorkspaceBudget({
        workspaceId: activeWorkspace.id,
        userId: user.id,
        categoryId: selectedCatId,
        month,
        limitAmount: parsedLimit,
        alertThresholdPct: parsedThreshold,
      });
      setStatusMsg(
        result.updated
          ? "Monthly budget updated."
          : "Monthly budget created."
      );
      await load();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save budget.");
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(item: BudgetItemProgress) {
    if (!activeWorkspace) return;
    Alert.alert("Remove budget", `Delete budget for ${item.category_name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteWorkspaceBudget(activeWorkspace.id, item.id);
            await load();
          } catch (err) {
            setErrorMsg(
              err instanceof Error ? err.message : "Could not delete budget."
            );
          }
        },
      },
    ]);
  }

  const canWrite = activeWorkspace?.role !== "viewer";
  const canDelete =
    activeWorkspace?.role === "owner" || activeWorkspace?.role === "admin";

  const renderProgressCard = (item: BudgetItemProgress) => {
    const barColor =
      item.status === "exceeded"
        ? theme.expense
        : item.status === "warning"
          ? theme.warning
          : theme.income;

    return (
      <Card key={item.id} style={{ gap: 10 }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {item.category_name}
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              {formatCurrency(item.spent_amount, currency)} spent of{" "}
              {formatCurrency(item.limit_amount, currency)}
            </Text>
          </View>
          <View style={styles.rightActions}>
            <BadgePill
              label={
                item.status === "exceeded"
                  ? "Over budget"
                  : item.status === "warning"
                    ? "Near limit"
                    : "On track"
              }
              tone={
                item.status === "exceeded"
                  ? "expense"
                  : item.status === "warning"
                    ? "warning"
                    : "income"
              }
            />
            {canWrite ? (
              <Pressable
                onPress={() => handleSelectBudgetForEdit(item)}
                hitSlop={8}
                accessibilityLabel={`Edit ${item.category_name}`}
              >
                <Ionicons name="create-outline" size={18} color={theme.primary} />
              </Pressable>
            ) : null}
            {canDelete ? (
              <Pressable
                onPress={() => handleDelete(item)}
                hitSlop={8}
                accessibilityLabel={`Delete ${item.category_name}`}
              >
                <Ionicons name="trash-outline" size={18} color={theme.expense} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={[styles.track, { backgroundColor: theme.surfaceMuted }]}>
          <View
            style={[
              styles.fill,
              {
                backgroundColor: barColor,
                width: `${Math.min(100, Math.max(2, item.utilization_pct))}%`,
              },
            ]}
          />
        </View>

        <View style={styles.rowBetween}>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>
            {item.utilization_pct}% used
          </Text>
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color:
                item.remaining_amount >= 0 ? theme.income : theme.expense,
            }}
          >
            {item.remaining_amount >= 0
              ? `${formatCurrency(item.remaining_amount, currency)} left`
              : `${formatCurrency(Math.abs(item.remaining_amount), currency)} over`}
          </Text>
        </View>
      </Card>
    );
  };

  return (
    <ScrollView
      ref={scrollRef}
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
      <Card style={styles.monthHeader}>
        <Pressable onPress={() => shiftMonth(-1)} hitSlop={10}>
          <Ionicons name="chevron-back" size={22} color={theme.text} />
        </Pressable>
        <View style={{ alignItems: "center" }}>
          <Text style={[styles.monthTitle, { color: theme.text }]}>
            {month}
          </Text>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>
            Monthly spent: {formatCurrency(totalSpent, currency)}
          </Text>
        </View>
        <Pressable onPress={() => shiftMonth(1)} hitSlop={10}>
          <Ionicons name="chevron-forward" size={22} color={theme.text} />
        </Pressable>
      </Card>

      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
      {statusMsg ? <StatusBanner kind="success" message={statusMsg} /> : null}

      <StatusBanner
        kind="info"
        message="Monthly Budget is a spending cap only. Available Budget = Budget − Expenses, and Reserved Savings = Income − Budget."
      />

      {monthlyPlan ? (
        <Card style={{ gap: 8 }}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            Monthly Plan Summary ({month})
          </Text>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 13, color: theme.textMuted }}>
              Total Monthly Income
            </Text>
            <Text style={{ fontSize: 13, fontWeight: "700", color: theme.income }}>
              {formatCurrency(monthlyPlan.monthlyIncome, currency)}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 13, color: theme.textMuted }}>
              Monthly Spending Budget
            </Text>
            <Text style={{ fontSize: 13, fontWeight: "700", color: theme.text }}>
              {monthlyPlan.hasOverallBudget && monthlyPlan.monthlyBudgetLimit !== null
                ? formatCurrency(monthlyPlan.monthlyBudgetLimit, currency)
                : "Not set"}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 13, color: theme.textMuted }}>
              Total Monthly Expenses
            </Text>
            <Text style={{ fontSize: 13, fontWeight: "700", color: theme.expense }}>
              {formatCurrency(monthlyPlan.monthlyExpenses, currency)}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: theme.text }}>
              Available Budget
            </Text>
            <Text
              style={{
                fontSize: 14,
                fontWeight: "800",
                color: !monthlyPlan.hasOverallBudget
                  ? theme.textMuted
                  : monthlyPlan.isOverBudget
                    ? theme.expense
                    : theme.income,
              }}
            >
              {monthlyPlan.hasOverallBudget && monthlyPlan.availableBudget !== null
                ? formatCurrency(monthlyPlan.availableBudget, currency)
                : "Not set"}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: theme.text }}>
              {monthlyPlan.hasBudgetShortfall
                ? "Budget Shortfall"
                : "Reserved Savings"}
            </Text>
            <Text
              style={{
                fontSize: 14,
                fontWeight: "800",
                color: !monthlyPlan.hasOverallBudget
                  ? theme.textMuted
                  : monthlyPlan.hasBudgetShortfall
                    ? theme.expense
                    : theme.primary,
              }}
            >
              {monthlyPlan.hasOverallBudget && monthlyPlan.reservedSavings !== null
                ? formatCurrency(monthlyPlan.reservedSavings, currency)
                : "Not set"}
            </Text>
          </View>
          {monthlyPlan.hasBudgetShortfall ? (
            <StatusBanner
              kind="error"
              message={`Budget exceeds this month's income by ${formatCurrency(monthlyPlan.budgetShortfallAmount, currency)}.`}
            />
          ) : null}
        </Card>
      ) : null}

      {loading ? (
        <View style={{ gap: 10 }}>
          <SkeletonBlock height={110} />
          <SkeletonBlock height={110} />
        </View>
      ) : (
        <>
          {overallBudget ? renderProgressCard(overallBudget) : null}
          {categoryBudgets.map(renderProgressCard)}

          {!overallBudget && categoryBudgets.length === 0 ? (
            <EmptyState
              icon="pie-chart-outline"
              title="No budgets for this month"
              description="Set an overall monthly cap or category spending limit below."
            />
          ) : null}
        </>
      )}

      {canWrite ? (
        <Card>
          <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 6 }]}>
            {existingBudgetForTarget
              ? `Edit ${existingBudgetForTarget.category_name} (${month})`
              : `Set New Budget (${month})`}
          </Text>
          {existingBudgetForTarget ? (
            <Text style={{ fontSize: 12, color: theme.textMuted, marginBottom: 10 }}>
              A limit of {formatCurrency(existingBudgetForTarget.limit_amount, currency)} is already set for {month}. Saving updates the existing budget instead of creating a duplicate.
            </Text>
          ) : null}
          <Text style={{ fontSize: 12, color: theme.textMuted, marginBottom: 8 }}>
            Target category
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 12 }}
          >
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setSelectedCatId(null)}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      selectedCatId === null
                        ? theme.primary
                        : theme.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    color:
                      selectedCatId === null ? theme.primaryText : theme.text,
                  }}
                >
                  {overallBudget ? "Overall Budget (Set)" : "Overall Budget"}
                </Text>
              </Pressable>
              {categories.map((cat) => {
                const selected = selectedCatId === cat.id;
                const alreadySet = categoryBudgets.some(
                  (b) => b.category_id === cat.id
                );
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCatId(cat.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected
                          ? theme.primary
                          : theme.surfaceMuted,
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
                      {alreadySet ? `${cat.name} (Set)` : cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <InputField
            label={`Limit (${currency})`}
            value={limitAmount}
            onChangeText={setLimitAmount}
            keyboardType="decimal-pad"
            placeholder="e.g. 25000"
          />
          <InputField
            label="Warning threshold (%)"
            value={thresholdPct}
            onChangeText={setThresholdPct}
            keyboardType="number-pad"
            placeholder="80"
          />
          <PrimaryButton
            label={
              existingBudgetForTarget
                ? "Update Monthly Budget"
                : "Save Monthly Budget"
            }
            onPress={handleSaveBudget}
            loading={saving}
            icon="save-outline"
          />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 28 },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthTitle: { fontSize: 17, fontWeight: "700" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  rightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  track: { height: 9, borderRadius: 6, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
});
