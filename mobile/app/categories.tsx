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
import {
  CATEGORY_COLOR_PRESETS,
  CATEGORY_ICON_PRESETS,
} from "@shared/lib/validations/category-budget";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import {
  archiveCustomCategory,
  createCustomCategory,
  deleteCustomCategory,
  fetchWorkspaceCategories,
  updateCustomCategory,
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

const IONICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  tag: "pricetag-outline",
  utensils: "restaurant-outline",
  "shopping-cart": "cart-outline",
  "shopping-bag": "bag-handle-outline",
  car: "car-outline",
  home: "home-outline",
  zap: "flash-outline",
  "heart-pulse": "heart-outline",
  film: "film-outline",
  "graduation-cap": "school-outline",
  plane: "airplane-outline",
  briefcase: "briefcase-outline",
  laptop: "laptop-outline",
  "trending-up": "trending-up-outline",
  gift: "gift-outline",
  wallet: "wallet-outline",
  shield: "shield-checkmark-outline",
  repeat: "repeat-outline",
  "plus-circle": "add-circle-outline",
};

function resolveIonicon(iconId: string): keyof typeof Ionicons.glyphMap {
  return IONICON_MAP[iconId] ?? "pricetag-outline";
}

export default function CategoriesScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, user } = useAuth();
  const insets = useSafeAreaInsets();

  const [categories, setCategories] = React.useState<MobileCategoryOption[]>(
    []
  );
  const [editingCat, setEditingCat] =
    React.useState<MobileCategoryOption | null>(null);
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<"expense" | "income">("expense");
  const [color, setColor] = React.useState<string>(CATEGORY_COLOR_PRESETS[0]);
  const [icon, setIcon] = React.useState<string>(CATEGORY_ICON_PRESETS[0].id);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const scrollRef = React.useRef<ScrollView>(null);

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

  function resetForm() {
    setEditingCat(null);
    setName("");
    setType("expense");
    setColor(CATEGORY_COLOR_PRESETS[0]);
    setIcon(CATEGORY_ICON_PRESETS[0].id);
  }

  function startEdit(cat: MobileCategoryOption) {
    setErrorMsg(null);
    setStatusMsg(null);
    setEditingCat(cat);
    setName(cat.name);
    setType(cat.type);
    setColor(cat.color || CATEGORY_COLOR_PRESETS[0]);
    setIcon(cat.icon || "tag");
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  async function handleSave() {
    if (!activeWorkspace || !user || saving) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      if (editingCat) {
        await updateCustomCategory({
          workspaceId: activeWorkspace.id,
          categoryId: editingCat.id,
          type: editingCat.type,
          name,
          color,
          icon,
        });
        setStatusMsg(`Updated "${name.trim()}" category.`);
        resetForm();
      } else {
        await createCustomCategory({
          workspaceId: activeWorkspace.id,
          userId: user.id,
          name,
          type,
          color,
          icon,
        });
        setStatusMsg("Custom category created.");
        resetForm();
      }
      await load();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save category."
      );
    } finally {
      setSaving(false);
    }
  }

  function confirmArchive(cat: MobileCategoryOption, nextArchived: boolean) {
    if (!activeWorkspace) return;
    Alert.alert(
      nextArchived ? "Archive category" : "Restore category",
      nextArchived
        ? `Archive "${cat.name}"? Existing transactions and budgets will keep their label, and it will be hidden from new entry pickers.`
        : `Restore "${cat.name}" so it appears in new entry pickers again?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: nextArchived ? "Archive" : "Restore",
          onPress: async () => {
            try {
              await archiveCustomCategory(
                activeWorkspace.id,
                cat.id,
                nextArchived
              );
              setStatusMsg(
                nextArchived
                  ? `"${cat.name}" archived.`
                  : `"${cat.name}" restored.`
              );
              if (editingCat?.id === cat.id) resetForm();
              await load();
            } catch (err) {
              setErrorMsg(
                err instanceof Error ? err.message : "Archive action failed."
              );
            }
          },
        },
      ]
    );
  }

  function confirmDelete(cat: MobileCategoryOption) {
    if (!activeWorkspace) return;
    Alert.alert("Delete category", `Remove unused custom category "${cat.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteCustomCategory(activeWorkspace.id, cat.id);
            setStatusMsg(`Deleted "${cat.name}".`);
            if (editingCat?.id === cat.id) resetForm();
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
  const activeCustomCats = categories.filter(
    (c) => !c.is_system && !c.is_archived
  );
  const archivedCustomCats = categories.filter(
    (c) => !c.is_system && c.is_archived
  );
  const systemCats = categories.filter((c) => c.is_system);

  return (
    <ScrollView
      ref={scrollRef}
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
            {editingCat
              ? `Edit Category: ${editingCat.name}`
              : "New Custom Category"}
          </Text>
          {!editingCat ? (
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
          ) : null}
          <InputField
            label="Category name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Tuition, Fuel, Side Gig"
          />
          <Text style={{ fontSize: 12, fontWeight: "600", color: theme.text }}>
            Icon
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {CATEGORY_ICON_PRESETS.map((preset) => {
                const active = icon === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => setIcon(preset.id)}
                    style={[
                      styles.iconChoice,
                      {
                        backgroundColor: active
                          ? theme.primarySoft
                          : theme.surfaceMuted,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                    accessibilityLabel={`Select ${preset.label} icon`}
                  >
                    <Ionicons
                      name={resolveIonicon(preset.id)}
                      size={18}
                      color={active ? theme.primary : theme.textMuted}
                    />
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          <Text style={{ fontSize: 12, fontWeight: "600", color: theme.text }}>
            Color
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {CATEGORY_COLOR_PRESETS.slice(0, 12).map((preset) => (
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
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label={editingCat ? "Save Changes" : "Create Category"}
                onPress={handleSave}
                loading={saving}
                icon={editingCat ? "checkmark-circle-outline" : "add-circle-outline"}
              />
            </View>
            {editingCat ? (
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Cancel"
                  variant="outline"
                  onPress={resetForm}
                />
              </View>
            ) : null}
          </View>
        </Card>
      ) : null}

      {loading ? (
        <SkeletonBlock height={140} />
      ) : (
        <>
          <Card style={{ gap: 10 }}>
            <Text style={[styles.title, { color: theme.text }]}>
              Custom Workspace Categories ({activeCustomCats.length})
            </Text>
            {activeCustomCats.length === 0 ? (
              <Text style={{ fontSize: 13, color: theme.textMuted }}>
                No active custom categories yet.
              </Text>
            ) : (
              activeCustomCats.map((cat) => (
                <View key={cat.id} style={styles.catRow}>
                  <View style={styles.catLeft}>
                    <View
                      style={[
                        styles.iconBadge,
                        { backgroundColor: `${cat.color}22` },
                      ]}
                    >
                      <Ionicons
                        name={resolveIonicon(cat.icon)}
                        size={15}
                        color={cat.color}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 14, fontWeight: "600", color: theme.text, flexShrink: 1 }}
                    >
                      {cat.name}
                    </Text>
                  </View>
                  <View style={styles.catRight}>
                    <BadgePill
                      label={cat.type}
                      tone={cat.type === "income" ? "income" : "expense"}
                    />
                    {canCreate ? (
                      <>
                        <Pressable
                          onPress={() => startEdit(cat)}
                          hitSlop={8}
                          accessibilityLabel={`Edit ${cat.name}`}
                        >
                          <Ionicons
                            name="create-outline"
                            size={18}
                            color={theme.primary}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => confirmArchive(cat, true)}
                          hitSlop={8}
                          accessibilityLabel={`Archive ${cat.name}`}
                        >
                          <Ionicons
                            name="archive-outline"
                            size={18}
                            color={theme.textMuted}
                          />
                        </Pressable>
                      </>
                    ) : null}
                    {canDelete ? (
                      <Pressable
                        onPress={() => confirmDelete(cat)}
                        hitSlop={8}
                        accessibilityLabel={`Delete ${cat.name}`}
                      >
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

          {archivedCustomCats.length > 0 ? (
            <Card style={{ gap: 10 }}>
              <Text style={[styles.title, { color: theme.textMuted }]}>
                Archived Categories ({archivedCustomCats.length})
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Hidden from new forms while preserving past transactions and analytics.
              </Text>
              {archivedCustomCats.map((cat) => (
                <View key={cat.id} style={styles.catRow}>
                  <View style={styles.catLeft}>
                    <View
                      style={[
                        styles.iconBadge,
                        { backgroundColor: theme.surfaceMuted },
                      ]}
                    >
                      <Ionicons
                        name={resolveIonicon(cat.icon)}
                        size={15}
                        color={theme.textMuted}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 14, color: theme.textMuted }}
                    >
                      {cat.name}
                    </Text>
                  </View>
                  <View style={styles.catRight}>
                    {canCreate ? (
                      <Pressable
                        onPress={() => confirmArchive(cat, false)}
                        hitSlop={8}
                        accessibilityLabel={`Restore ${cat.name}`}
                      >
                        <Ionicons
                          name="refresh-outline"
                          size={18}
                          color={theme.primary}
                        />
                      </Pressable>
                    ) : null}
                    {canDelete ? (
                      <Pressable
                        onPress={() => confirmDelete(cat)}
                        hitSlop={8}
                        accessibilityLabel={`Delete ${cat.name}`}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={theme.expense}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </Card>
          ) : null}

          <Card style={{ gap: 10 }}>
            <Text style={[styles.title, { color: theme.text }]}>
              System Categories ({systemCats.length})
            </Text>
            {systemCats.map((cat) => (
              <View key={cat.id} style={styles.catRow}>
                <View style={styles.catLeft}>
                  <View
                    style={[
                      styles.iconBadge,
                      { backgroundColor: `${cat.color}22` },
                    ]}
                  >
                    <Ionicons
                      name={resolveIonicon(cat.icon)}
                      size={15}
                      color={cat.color}
                    />
                  </View>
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
  iconChoice: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
    gap: 8,
  },
  catLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  catRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
