import React from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  getLocalIsoDate,
  getLocalMonthKey,
  groupTransactionsByDay,
} from "@shared/lib/finance/summary";
import { getMonthDateBounds } from "@shared/lib/finance/budgets-math";
import { isValidIsoDate } from "@shared/lib/validations/transaction";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { formatCurrency, formatShortDate } from "@/lib/currency";
import {
  createReceiptSignedUrl,
  deleteTransactionRecord,
  fetchMonthTransactionMarkers,
  fetchPaginatedTransactions,
  type CalendarDayMarker,
  type MobileTransactionItem,
} from "@/lib/finance";
import { MonthCalendarCard } from "@/components/MonthCalendarCard";
import {
  BadgePill,
  Card,
  EmptyState,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";

type DatePeriodMode = "all" | "month" | "day";

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function shiftIsoDay(isoDay: string, delta: number): string {
  const [y, m, day] = isoDay.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, day + delta));
  return d.toISOString().slice(0, 10);
}

function getMonthEndIso(monthKey: string): string {
  const { nextMonthDate } = getMonthDateBounds(monthKey);
  return shiftIsoDay(nextMonthDate, -1);
}

export default function TransactionsScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, user, currency } = useAuth();
  const router = useRouter();

  const [items, setItems] = React.useState<MobileTransactionItem[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [hasMore, setHasMore] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<
    "all" | "income" | "expense"
  >("all");

  const [dateMode, setDateMode] = React.useState<DatePeriodMode>("all");
  const [selectedMonth, setSelectedMonth] = React.useState(() =>
    getLocalMonthKey()
  );
  const [selectedDate, setSelectedDate] = React.useState(() =>
    getLocalIsoDate()
  );
  const [calendarMonth, setCalendarMonth] = React.useState(() =>
    getLocalMonthKey()
  );
  const [calendarMarkers, setCalendarMarkers] = React.useState<
    Record<string, CalendarDayMarker>
  >({});
  const [dateInput, setDateInput] = React.useState(() => getLocalIsoDate());

  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const dateBounds = React.useMemo<{ from?: string; to?: string }>(() => {
    if (dateMode === "month") {
      return {
        from: `${selectedMonth}-01`,
        to: getMonthEndIso(selectedMonth),
      };
    }
    if (dateMode === "day" && isValidIsoDate(selectedDate)) {
      return {
        from: selectedDate,
        to: selectedDate,
      };
    }
    return {};
  }, [dateMode, selectedMonth, selectedDate]);

  const loadPage = React.useCallback(
    async (targetPage: number, append: boolean) => {
      if (!activeWorkspace) {
        setLoading(false);
        return;
      }
      if (append) setLoadingMore(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const [res, markers] = await Promise.all([
          fetchPaginatedTransactions({
            workspaceId: activeWorkspace.id,
            page: targetPage,
            q: appliedSearch,
            type: typeFilter,
            from: dateBounds.from,
            to: dateBounds.to,
          }),
          dateMode === "day" && !append
            ? fetchMonthTransactionMarkers(activeWorkspace.id, calendarMonth)
            : Promise.resolve(null),
        ]);
        setItems((prev) => (append ? [...prev, ...res.items] : res.items));
        setTotalCount(res.totalCount);
        setPage(targetPage);
        setHasMore(res.hasMore);
        if (markers) {
          setCalendarMarkers(markers);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Unable to load transactions."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [
      activeWorkspace,
      appliedSearch,
      typeFilter,
      dateMode,
      calendarMonth,
      dateBounds.from,
      dateBounds.to,
    ]
  );

  useFocusEffect(
    React.useCallback(() => {
      void loadPage(1, false);
    }, [loadPage])
  );

  const dailySections = React.useMemo(() => {
    return groupTransactionsByDay(items).map((group) => ({
      title: group.date,
      income: group.income,
      expenses: group.expenses,
      data: group.items,
    }));
  }, [items]);

  function applyExactDateInput(raw: string) {
    const trimmed = raw.trim();
    if (isValidIsoDate(trimmed)) {
      setSelectedDate(trimmed);
      setCalendarMonth(trimmed.slice(0, 7));
      setDateInput(trimmed);
      setDateMode("day");
    } else if (trimmed.length === 0) {
      setDateMode("all");
    } else {
      setErrorMsg("Enter a valid date in YYYY-MM-DD format (e.g. 2026-12-15).");
    }
  }

  function canModify(tx: MobileTransactionItem): boolean {
    if (!activeWorkspace || !user) return false;
    if (activeWorkspace.role === "owner" || activeWorkspace.role === "admin") {
      return true;
    }
    return activeWorkspace.role === "member" && tx.user_id === user.id;
  }

  async function handleViewReceipt(receiptPath: string) {
    if (!activeWorkspace) return;
    try {
      const signedUrl = await createReceiptSignedUrl(
        receiptPath,
        activeWorkspace.id
      );
      await WebBrowser.openBrowserAsync(signedUrl);
    } catch (err) {
      Alert.alert(
        "Receipt Preview",
        err instanceof Error ? err.message : "Could not open receipt."
      );
    }
  }

  function confirmDelete(tx: MobileTransactionItem) {
    if (!activeWorkspace) return;
    Alert.alert(
      "Delete transaction",
      `Remove "${tx.title}" (${formatCurrency(tx.amount, currency)})?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteTransactionRecord({
                id: tx.id,
                workspaceId: activeWorkspace.id,
                receiptPath: tx.receipt_path,
              });
              void loadPage(1, false);
            } catch (err) {
              setErrorMsg(
                err instanceof Error ? err.message : "Delete failed."
              );
            }
          },
        },
      ]
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.controls,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchInputWrap,
              {
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
              },
            ]}
          >
            <Ionicons
              name="search-outline"
              size={17}
              color={theme.textMuted}
            />
            <TextInput
              value={searchText}
              onChangeText={(text) => {
                setSearchText(text);
                if (!text.trim() && appliedSearch) {
                  setAppliedSearch("");
                }
              }}
              onSubmitEditing={() => setAppliedSearch(searchText.trim())}
              placeholder="Search title, notes, or method..."
              placeholderTextColor={theme.textMuted}
              returnKeyType="search"
              style={[styles.searchInput, { color: theme.text }]}
            />
            {searchText.length > 0 ? (
              <Pressable
                onPress={() => {
                  setSearchText("");
                  setAppliedSearch("");
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={{ padding: 4 }}
              >
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={theme.textMuted}
                />
              </Pressable>
            ) : null}
          </View>
          {activeWorkspace?.role !== "viewer" ? (
            <Pressable
              onPress={() => router.push("/transaction-form")}
              style={[styles.addBtn, { backgroundColor: theme.primary }]}
              accessibilityLabel="Add transaction"
            >
              <Ionicons name="add" size={22} color={theme.primaryText} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterPills}>
          {(["all", "expense", "income"] as const).map((t) => {
            const active = typeFilter === t;
            return (
              <Pressable
                key={t}
                onPress={() => setTypeFilter(t)}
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
                  {t}
                </Text>
              </Pressable>
            );
          })}
          <Text style={[styles.countLabel, { color: theme.textMuted }]}>
            {totalCount} matching
          </Text>
        </View>

        <View style={styles.dateModeRow}>
          {(
            [
              { id: "all", label: "All Dates" },
              { id: "month", label: "Monthly" },
              { id: "day", label: "Calendar" },
            ] as const
          ).map((mode) => {
            const active = dateMode === mode.id;
            return (
              <Pressable
                key={mode.id}
                onPress={() => {
                  setErrorMsg(null);
                  setDateMode(mode.id);
                }}
                style={[
                  styles.dateModePill,
                  {
                    backgroundColor: active
                      ? theme.primarySoft
                      : theme.surfaceMuted,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "600",
                    color: active ? theme.primary : theme.textMuted,
                  }}
                >
                  {mode.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {dateMode === "month" ? (
          <View style={styles.periodSelectorRow}>
            <Pressable
              onPress={() =>
                setSelectedMonth((prev) => shiftMonthKey(prev, -1))
              }
              hitSlop={8}
              style={[
                styles.stepBtn,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}
              accessibilityLabel="Previous month"
            >
              <Ionicons name="chevron-back" size={16} color={theme.text} />
            </Pressable>
            <Text style={[styles.periodLabel, { color: theme.text }]}>
              {selectedMonth}
            </Text>
            <Pressable
              onPress={() =>
                setSelectedMonth((prev) => shiftMonthKey(prev, 1))
              }
              hitSlop={8}
              style={[
                styles.stepBtn,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}
              accessibilityLabel="Next month"
            >
              <Ionicons name="chevron-forward" size={16} color={theme.text} />
            </Pressable>
            <Pressable
              onPress={() => setSelectedMonth(getLocalMonthKey())}
              style={[
                styles.quickChip,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: "600", color: theme.text }}>
                This Month
              </Text>
            </Pressable>
          </View>
        ) : null}

        {dateMode === "day" ? (
          <View style={styles.periodSelectorRow}>
            <Pressable
              onPress={() => {
                const prevDay = shiftIsoDay(selectedDate, -1);
                setSelectedDate(prevDay);
                setDateInput(prevDay);
              }}
              hitSlop={8}
              style={[
                styles.stepBtn,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}
              accessibilityLabel="Previous date"
            >
              <Ionicons name="chevron-back" size={16} color={theme.text} />
            </Pressable>
            <TextInput
              value={dateInput}
              onChangeText={setDateInput}
              onSubmitEditing={() => applyExactDateInput(dateInput)}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.dateTextInput,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />
            <Pressable
              onPress={() => {
                const nextDay = shiftIsoDay(selectedDate, 1);
                setSelectedDate(nextDay);
                setDateInput(nextDay);
              }}
              hitSlop={8}
              style={[
                styles.stepBtn,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}
              accessibilityLabel="Next date"
            >
              <Ionicons name="chevron-forward" size={16} color={theme.text} />
            </Pressable>
            <Pressable
              onPress={() => applyExactDateInput(dateInput)}
              style={[
                styles.quickChip,
                {
                  backgroundColor: theme.primarySoft,
                  borderColor: theme.primary,
                },
              ]}
            >
              <Text
                style={{ fontSize: 11, fontWeight: "700", color: theme.primary }}
              >
                Go
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const yesterday = shiftIsoDay(getLocalIsoDate(), -1);
                setSelectedDate(yesterday);
                setDateInput(yesterday);
              }}
              style={[
                styles.quickChip,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: "600", color: theme.text }}>
                Yesterday
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {errorMsg ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <StatusBanner kind="error" message={errorMsg} />
        </View>
      ) : null}

      {loading ? (
        <View style={{ padding: 16, gap: 10 }}>
          <SkeletonBlock height={78} />
          <SkeletonBlock height={78} />
          <SkeletonBlock height={78} />
          <SkeletonBlock height={78} />
        </View>
      ) : (
        <SectionList
          sections={dailySections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            dateMode === "day" ? (
              <MonthCalendarCard
                monthKey={calendarMonth}
                selectedDate={selectedDate}
                todayDate={getLocalIsoDate()}
                markers={calendarMarkers}
                currency={currency}
                canAdd={activeWorkspace?.role !== "viewer"}
                onSelectDate={(iso) => {
                  setSelectedDate(iso);
                  setCalendarMonth(iso.slice(0, 7));
                  setDateInput(iso);
                }}
                onShiftMonth={(delta) =>
                  setCalendarMonth((prev) => shiftMonthKey(prev, delta))
                }
                onShiftDay={(delta) => {
                  const next = shiftIsoDay(selectedDate, delta);
                  setSelectedDate(next);
                  setCalendarMonth(next.slice(0, 7));
                  setDateInput(next);
                }}
                onJumpToday={() => {
                  const today = getLocalIsoDate();
                  setSelectedDate(today);
                  setCalendarMonth(today.slice(0, 7));
                  setDateInput(today);
                }}
                onAddOnSelectedDate={() =>
                  router.push({
                    pathname: "/transaction-form",
                    params: { transactionDate: selectedDate },
                  })
                }
              />
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => loadPage(1, false)}
              tintColor={theme.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title="No matching transactions"
              description={
                dateMode === "all"
                  ? "Record an income or expense entry or clear your current search filter."
                  : "No transactions found for the selected date filter. Step to another date/month or tap All Dates."
              }
              actionLabel={
                dateMode !== "all"
                  ? "Show All Dates"
                  : activeWorkspace?.role !== "viewer"
                    ? "Add Transaction"
                    : undefined
              }
              onAction={() => {
                if (dateMode !== "all") {
                  setDateMode("all");
                } else {
                  router.push("/transaction-form");
                }
              }}
            />
          }
          renderSectionHeader={({ section }) => (
            <View style={styles.dayHeader}>
              <Text style={[styles.dayHeaderDate, { color: theme.text }]}>
                {formatShortDate(section.title)}
              </Text>
              <View style={styles.dayTotalsRow}>
                {section.income > 0 ? (
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: theme.income,
                    }}
                  >
                    +{formatCurrency(section.income, currency)}
                  </Text>
                ) : null}
                {section.expenses > 0 ? (
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: theme.expense,
                    }}
                  >
                    -{formatCurrency(section.expenses, currency)}
                  </Text>
                ) : null}
              </View>
            </View>
          )}
          renderItem={({ item }) => (
            <Card style={styles.txCard}>
              <View style={styles.txTop}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text
                    numberOfLines={1}
                    style={[styles.txTitle, { color: theme.text }]}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={{
                      color: theme.textMuted,
                      fontSize: 12,
                      marginTop: 2,
                    }}
                  >
                    {item.category?.name ?? "Uncategorized"} ·{" "}
                    {formatShortDate(item.transaction_date)}
                    {item.payment_method ? ` · ${item.payment_method}` : ""}
                  </Text>
                  {item.description ? (
                    <Text
                      numberOfLines={2}
                      style={{
                        color: theme.textMuted,
                        fontSize: 11,
                        marginTop: 3,
                      }}
                    >
                      {item.description}
                    </Text>
                  ) : null}
                </View>

                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "700",
                    color:
                      item.type === "income" ? theme.income : theme.expense,
                  }}
                >
                  {item.type === "income" ? "+" : "-"}
                  {formatCurrency(item.amount, currency)}
                </Text>
              </View>

              <View style={styles.txActions}>
                <BadgePill
                  label={item.type}
                  tone={item.type === "income" ? "income" : "expense"}
                />

                <View style={styles.actionGroup}>
                  {item.receipt_path ? (
                    <Pressable
                      onPress={() => handleViewReceipt(item.receipt_path!)}
                      style={styles.iconBtn}
                    >
                      <Ionicons
                        name="attach-outline"
                        size={18}
                        color={theme.primary}
                      />
                      <Text style={{ fontSize: 12, color: theme.primary }}>
                        Receipt
                      </Text>
                    </Pressable>
                  ) : null}

                  {canModify(item) ? (
                    <>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/transaction-form",
                            params: {
                              id: item.id,
                              type: item.type,
                              title: item.title,
                              amount: String(item.amount),
                              categoryId: item.category_id ?? "",
                              transactionDate: item.transaction_date,
                              paymentMethod: item.payment_method ?? "",
                              description: item.description ?? "",
                              receiptPath: item.receipt_path ?? "",
                            },
                          })
                        }
                        style={styles.iconBtn}
                      >
                        <Ionicons
                          name="create-outline"
                          size={18}
                          color={theme.textMuted}
                        />
                      </Pressable>

                      <Pressable
                        onPress={() => confirmDelete(item)}
                        style={styles.iconBtn}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={theme.expense}
                        />
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </View>
            </Card>
          )}
          ListFooterComponent={
            hasMore ? (
              <View style={{ marginTop: 8 }}>
                <PrimaryButton
                  label="Load More"
                  variant="outline"
                  loading={loadingMore}
                  onPress={() => loadPage(page + 1, true)}
                />
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  controls: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchInputWrap: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  filterPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  countLabel: {
    marginLeft: "auto",
    fontSize: 12,
  },
  dateModeRow: {
    flexDirection: "row",
    gap: 8,
  },
  dateModePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  periodSelectorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  periodLabel: {
    fontSize: 14,
    fontWeight: "700",
    minWidth: 72,
    textAlign: "center",
  },
  dateTextInput: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  listContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 24,
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 6,
    paddingBottom: 2,
  },
  dayHeaderDate: {
    fontSize: 13,
    fontWeight: "700",
  },
  dayTotalsRow: {
    flexDirection: "row",
    gap: 10,
  },
  txCard: {
    padding: 14,
    gap: 10,
  },
  txTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  txTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  txActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actionGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 2,
  },
});
