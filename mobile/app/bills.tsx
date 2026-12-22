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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BillListItem } from "@shared/lib/finance/bills-math";
import { getLocalIsoDate } from "@shared/lib/finance/summary";
import { BILL_FREQUENCY_OPTIONS } from "@shared/lib/validations/bill";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { formatCurrency, formatShortDate } from "@/lib/currency";
import {
  createWorkspaceBill,
  deleteWorkspaceBill,
  fetchWorkspaceBills,
  markWorkspaceBillPaid,
  updateWorkspaceBillStatus,
} from "@/lib/finance";
import { scheduleBillReminder } from "@/lib/notifications";
import {
  BadgePill,
  Card,
  EmptyState,
  InputField,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";

export default function BillsScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, user, currency } = useAuth();
  const insets = useSafeAreaInsets();

  const [items, setItems] = React.useState<BillListItem[]>([]);
  const [monthlyEstimate, setMonthlyEstimate] = React.useState(0);
  const [dueSoonCount, setDueSoonCount] = React.useState(0);

  const [name, setName] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [nextDueDate, setNextDueDate] = React.useState(getLocalIsoDate());
  const [kind, setKind] = React.useState<"bill" | "subscription">("bill");
  const [frequency, setFrequency] =
    React.useState<(typeof BILL_FREQUENCY_OPTIONS)[number]["value"]>("monthly");

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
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
      const res = await fetchWorkspaceBills(activeWorkspace.id);
      setItems(res.items);
      setMonthlyEstimate(res.monthlyRecurringEstimate);
      setDueSoonCount(res.dueSoonCount);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to load bills.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  async function handleCreateBill() {
    if (!activeWorkspace || !user) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      await createWorkspaceBill({
        workspaceId: activeWorkspace.id,
        userId: user.id,
        workspaceCurrency: currency,
        input: {
          name,
          vendor: null,
          kind,
          amount: Number(amount),
          frequency,
          nextDueDate,
          categoryId: null,
          autopay: false,
          reminderDaysBefore: 3,
          notes: null,
        },
      });
      setName("");
      setAmount("");
      setStatusMsg("Bill added.");
      await load();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to create bill."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkPaid(bill: BillListItem) {
    if (!activeWorkspace || !user) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const nextDue = await markWorkspaceBillPaid({
        workspaceId: activeWorkspace.id,
        userId: user.id,
        workspaceCurrency: currency,
        bill,
      });
      setStatusMsg(
        nextDue
          ? `Payment logged. Next due date: ${nextDue}.`
          : "One-time bill marked as paid."
      );
      await load();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to mark bill paid."
      );
    }
  }

  async function handleScheduleReminder(bill: BillListItem) {
    const res = await scheduleBillReminder({
      billName: bill.name,
      amountFormatted: formatCurrency(bill.amount, currency),
      dueDateIso: bill.next_due_date,
      reminderDaysBefore: bill.reminder_days_before,
    });
    if (res.scheduled) {
      setStatusMsg(`Local reminder scheduled for ${bill.name}.`);
    } else {
      setErrorMsg(res.reason ?? "Could not schedule reminder.");
    }
  }

  async function handleToggleBillStatus(bill: BillListItem) {
    if (!activeWorkspace) return;
    const nextStatus = bill.status === "active" ? "paused" : "active";
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await updateWorkspaceBillStatus(activeWorkspace.id, bill.id, nextStatus);
      setStatusMsg(
        nextStatus === "paused"
          ? `${bill.name} paused.`
          : `${bill.name} resumed.`
      );
      await load();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not update bill status."
      );
    }
  }

  function confirmDelete(bill: BillListItem) {
    if (!activeWorkspace) return;
    Alert.alert("Delete bill", `Remove "${bill.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteWorkspaceBill(activeWorkspace.id, bill.id);
            await load();
          } catch (err) {
            setErrorMsg(
              err instanceof Error ? err.message : "Delete not permitted."
            );
          }
        },
      },
    ]);
  }

  const canWrite = activeWorkspace?.role !== "viewer";
  const canDelete =
    activeWorkspace?.role === "owner" || activeWorkspace?.role === "admin";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: 24 + insets.bottom },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={load}
          tintColor={theme.primary}
        />
      }
    >
      <View style={styles.summaryRow}>
        <Card style={styles.summaryHalf}>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>
            Monthly Recurring
          </Text>
          <Text style={[styles.summaryVal, { color: theme.text }]}>
            {formatCurrency(monthlyEstimate, currency)}
          </Text>
        </Card>
        <Card style={styles.summaryHalf}>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>
            Due Within 7d
          </Text>
          <Text style={[styles.summaryVal, { color: theme.warning }]}>
            {dueSoonCount}
          </Text>
        </Card>
      </View>

      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
      {statusMsg ? <StatusBanner kind="success" message={statusMsg} /> : null}

      {loading ? (
        <SkeletonBlock height={130} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="No bills or subscriptions yet"
          description="Track rent, electricity, internet, or streaming subscriptions below."
        />
      ) : (
        items.map((bill) => (
          <Card key={bill.id} style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: theme.text }}>
                  {bill.name}
                </Text>
                <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                  Due {formatShortDate(bill.next_due_date)} · {bill.frequency}
                </Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: "700", color: theme.expense }}>
                {formatCurrency(bill.amount, currency)}
              </Text>
            </View>

            <View style={{ flexDirection: "row", gap: 8 }}>
              <BadgePill label={bill.kind} />
              <BadgePill
                label={bill.status}
                tone={bill.status === "active" ? "warning" : "neutral"}
              />
            </View>

            {canWrite ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {bill.status === "active" ? (
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label="Mark Paid"
                      onPress={() => handleMarkPaid(bill)}
                    />
                  </View>
                ) : null}
                <View style={{ flex: 1 }}>
                  <PrimaryButton
                    label="Remind Me"
                    variant="outline"
                    icon="notifications-outline"
                    onPress={() => handleScheduleReminder(bill)}
                  />
                </View>
                <Pressable
                  onPress={() => handleToggleBillStatus(bill)}
                  style={[styles.smallAction, { borderColor: theme.border }]}
                >
                  <Text style={{ fontSize: 12, color: theme.text }}>
                    {bill.status === "active" ? "Pause" : "Resume"}
                  </Text>
                </Pressable>
                {canDelete ? (
                  <Pressable
                    onPress={() => confirmDelete(bill)}
                    style={[styles.smallAction, { borderColor: theme.expense }]}
                  >
                    <Text style={{ fontSize: 12, color: theme.expense }}>
                      Delete
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </Card>
        ))
      )}

      {canWrite ? (
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: theme.text }}>
            Add Bill or Subscription
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["bill", "subscription"] as const).map((k) => {
              const active = kind === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setKind(k)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active
                        ? theme.primary
                        : theme.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      textTransform: "capitalize",
                      color: active ? theme.primaryText : theme.textMuted,
                    }}
                  >
                    {k}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <InputField
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. JioFiber Broadband"
          />
          <InputField
            label={`Amount (${currency})`}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="999"
          />
          <InputField
            label="Next due date (YYYY-MM-DD)"
            value={nextDueDate}
            onChangeText={setNextDueDate}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {BILL_FREQUENCY_OPTIONS.map((f) => {
                const active = frequency === f.value;
                return (
                  <Pressable
                    key={f.value}
                    onPress={() => setFrequency(f.value)}
                    style={[
                      styles.freqChip,
                      {
                        backgroundColor: active
                          ? theme.primary
                          : theme.surfaceMuted,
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
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          <PrimaryButton
            label="Add Bill"
            loading={saving}
            onPress={handleCreateBill}
            icon="add-circle-outline"
          />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 28 },
  summaryRow: { flexDirection: "row", gap: 10 },
  summaryHalf: { flex: 1 },
  summaryVal: { fontSize: 18, fontWeight: "700", marginTop: 4 },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  pill: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 8 },
  freqChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  smallAction: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: "center",
    minHeight: 44,
  },
});
