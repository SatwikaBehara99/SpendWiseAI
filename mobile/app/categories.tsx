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
import { Ionicons } from "@expo/vector-icons";
import { CATEGORY_COLOR_PRESETS } from "@shared/lib/validations/category-budget";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import {
  createCustomCategory,
  deleteCustomCategory,
  fetchWorkspaceCategories,
  type MobileCategoryOption,
} from "@/lib/finance";
import {
  BadgePill,
  Card,
  InputField,
  PrimaryButton,
  SkeletonBlock,
  StatusBanner,
} from "@/components/ui";

export default function CategoriesScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, user } = useAuth();
  const insets = useSafeAreaInsets();

  const [categories, setCategories] = React.useState<MobileCategoryOption[]>(
    []
  );
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<"expense" | "income">("expense");
  const [color, setColor] = React.useState<string>(CATEGORY_COLOR_PRESETS[0]);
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
      setCategories(await fetchWorkspaceCategories(activeWorkspace.id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load categories."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace]);

  useFocusEffect(
    React.useCallback(() => {
      void load();
    }, [load])
  );

  async function handleCreate() {
    if (!activeWorkspace || !user) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      await createCustomCategory({
        workspaceId: activeWorkspace.id,
        userId: user.id,
        name,
        type,
        color,
      });
      setName("");
      setStatusMsg("Custom category created.");
      await load();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not create category."
      );
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(cat: MobileCategoryOption) {
    if (!activeWorkspace) return;
    Alert.alert("Delete category", `Remove custom category "${cat.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteCustomCategory(activeWorkspace.id, cat.id);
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

  const canCreate = activeWorkspace?.role !== "viewer";
  const canDelete =
    activeWorkspace?.role === "owner" || activeWorkspace?.role === "admin";
  const customCats = categories.filter((c) => !c.is_system);
  const systemCats = categories.filter((c) => c.is_system);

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
      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
      {statusMsg ? <StatusBanner kind="success" message={statusMsg} /> : null}

      {canCreate ? (
        <Card style={{ gap: 10 }}>
          <Text style={[styles.title, { color: theme.text }]}>
            New Custom Category
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["expense", "income"] as const).map((t) => {
              const active = type === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setType(t)}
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
          </View>
          <InputField
            label="Category name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Tuition, Fuel, Side Gig"
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {CATEGORY_COLOR_PRESETS.slice(0, 8).map((preset) => (
              <Pressable
                key={preset}
                onPress={() => setColor(preset)}
                style={[
                  styles.swatch,
                  {
                    backgroundColor: preset,
                    borderWidth: color === preset ? 3 : 0,
                    borderColor: theme.text,
                  },
                ]}
              />
            ))}
          </View>
          <PrimaryButton
            label="Create Category"
            onPress={handleCreate}
            loading={saving}
            icon="add-circle-outline"
          />
        </Card>
      ) : null}

      {loading ? (
        <SkeletonBlock height={140} />
      ) : (
        <>
          <Card style={{ gap: 10 }}>
            <Text style={[styles.title, { color: theme.text }]}>
              Custom Workspace Categories ({customCats.length})
            </Text>
            {customCats.length === 0 ? (
              <Text style={{ fontSize: 13, color: theme.textMuted }}>
                No custom categories yet.
              </Text>
            ) : (
              customCats.map((cat) => (
                <View key={cat.id} style={styles.catRow}>
                  <View style={styles.catLeft}>
                    <View
                      style={[styles.dot, { backgroundColor: cat.color }]}
                    />
                    <Text style={{ fontSize: 14, fontWeight: "600", color: theme.text }}>
                      {cat.name}
                    </Text>
                  </View>
                  <View style={styles.catRight}>
                    <BadgePill
                      label={cat.type}
                      tone={cat.type === "income" ? "income" : "expense"}
                    />
                    {canDelete ? (
                      <Pressable onPress={() => confirmDelete(cat)} hitSlop={8}>
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={theme.expense}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </Card>

          <Card style={{ gap: 10 }}>
            <Text style={[styles.title, { color: theme.text }]}>
              System Categories ({systemCats.length})
            </Text>
            {systemCats.map((cat) => (
              <View key={cat.id} style={styles.catRow}>
                <View style={styles.catLeft}>
                  <View style={[styles.dot, { backgroundColor: cat.color }]} />
                  <Text style={{ fontSize: 14, color: theme.text }}>
                    {cat.name}
                  </Text>
                </View>
                <BadgePill
                  label={cat.type}
                  tone={cat.type === "income" ? "income" : "expense"}
                />
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 14, paddingBottom: 28 },
  title: { fontSize: 15, fontWeight: "700" },
  pill: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 8 },
  swatch: { width: 26, height: 26, borderRadius: 13 },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  catLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  catRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
