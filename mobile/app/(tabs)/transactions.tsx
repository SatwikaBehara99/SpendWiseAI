import React from "react";
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { formatCurrency, formatShortDate } from "@/lib/currency";
import {
  createReceiptSignedUrl,
  deleteTransactionRecord,
  fetchPaginatedTransactions,
  type MobileTransactionItem,
} from "@/lib/finance";
import {
  BadgePill,
  Card,
  EmptyState,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";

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
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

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
        const res = await fetchPaginatedTransactions({
          workspaceId: activeWorkspace.id,
          page: targetPage,
          q: appliedSearch,
          type: typeFilter,
        });
        setItems((prev) => (append ? [...prev, ...res.items] : res.items));
        setTotalCount(res.totalCount);
        setPage(targetPage);
        setHasMore(res.hasMore);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Unable to load transactions."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [activeWorkspace, appliedSearch, typeFilter]
  );

  useFocusEffect(
    React.useCallback(() => {
      void loadPage(1, false);
    }, [loadPage])
  );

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
            {totalCount} total
          </Text>
        </View>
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
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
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
              description="Record an income or expense entry or clear your current search filter."
              actionLabel={
                activeWorkspace?.role !== "viewer" ? "Add Transaction" : undefined
              }
              onAction={() => router.push("/transaction-form")}
            />
          }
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
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                    {item.category?.name ?? "Uncategorized"} ·{" "}
                    {formatShortDate(item.transaction_date)}
                    {item.payment_method ? ` · ${item.payment_method}` : ""}
                  </Text>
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
  listContent: {
    padding: 16,
    gap: 10,
    paddingBottom: 28,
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
