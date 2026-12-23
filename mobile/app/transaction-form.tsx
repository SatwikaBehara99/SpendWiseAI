import React from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getLocalIsoDate } from "@shared/lib/finance/summary";
import { PAYMENT_METHOD_OPTIONS } from "@shared/lib/validations/transaction";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import {
  createReceiptSignedUrl,
  fetchWorkspaceCategories,
  saveTransaction,
  uploadReceiptImage,
  type MobileCategoryOption,
} from "@/lib/finance";
import {
  Card,
  InputField,
  PrimaryButton,
  StatusBanner,
} from "@/components/ui";

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    type?: string;
    title?: string;
    amount?: string;
    categoryId?: string;
    transactionDate?: string;
    paymentMethod?: string;
    description?: string;
    receiptPath?: string;
  }>();

  const { theme } = useAppTheme();
  const { activeWorkspace, user, currency } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const isEditing = Boolean(params.id);
  const initialReceipt = params.receiptPath || null;

  const [type, setType] = React.useState<"income" | "expense">(
    params.type === "income" ? "income" : "expense"
  );
  const [title, setTitle] = React.useState(params.title ?? "");
  const [amount, setAmount] = React.useState(params.amount ?? "");
  const [transactionDate, setTransactionDate] = React.useState(
    params.transactionDate || getLocalIsoDate()
  );
  const [categoryId, setCategoryId] = React.useState<string>(
    params.categoryId ?? ""
  );
  const [paymentMethod, setPaymentMethod] = React.useState<string>(
    params.paymentMethod ?? "upi"
  );
  const [description, setDescription] = React.useState(
    params.description ?? ""
  );
  const [receiptPath, setReceiptPath] = React.useState<string | null>(
    initialReceipt
  );

  const [categories, setCategories] = React.useState<MobileCategoryOption[]>(
    []
  );
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!activeWorkspace) return;
    fetchWorkspaceCategories(activeWorkspace.id)
      .then(setCategories)
      .catch(() => undefined);
  }, [activeWorkspace]);

  const filteredCategories = React.useMemo(
    () =>
      categories.filter(
        (c) => c.type === type && (!c.is_archived || c.id === categoryId)
      ),
    [categories, type, categoryId]
  );

  async function pickReceipt(fromCamera: boolean) {
    if (!activeWorkspace || !user) return;
    setErrorMsg(null);

    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        setErrorMsg("Permission denied for receipt image selection.");
        return;
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            quality: 0.75,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 0.75,
          });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];

      setUploading(true);
      const uploadedPath = await uploadReceiptImage({
        workspaceId: activeWorkspace.id,
        userId: user.id,
        uri: asset.uri,
        fileName: asset.fileName ?? `receipt-${Date.now()}.jpg`,
        mimeType: asset.mimeType ?? "image/jpeg",
      });
      setReceiptPath(uploadedPath);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Receipt upload failed."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handlePreviewReceipt() {
    if (!receiptPath || !activeWorkspace) return;
    try {
      const url = await createReceiptSignedUrl(receiptPath, activeWorkspace.id);
      await WebBrowser.openBrowserAsync(url);
    } catch (err) {
      Alert.alert(
        "Receipt Preview",
        err instanceof Error ? err.message : "Could not open receipt."
      );
    }
  }

  async function handleSubmit() {
    if (!activeWorkspace || !user) return;
    setErrorMsg(null);
    setSaving(true);

    try {
      await saveTransaction({
        id: params.id,
        workspaceId: activeWorkspace.id,
        userId: user.id,
        workspaceCurrency: currency,
        previousReceiptPath: initialReceipt,
        input: {
          title,
          amount: Number(amount),
          type,
          categoryId: categoryId || null,
          transactionDate,
          paymentMethod: paymentMethod || null,
          description: description || null,
          receiptPath,
        },
      });
      router.back();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save transaction."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: 24 + insets.bottom },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}

      <Card style={{ gap: 12 }}>
        <View style={styles.typeRow}>
          {(["expense", "income"] as const).map((t) => {
            const active = type === t;
            const bg = active
              ? t === "income"
                ? theme.income
                : theme.expense
              : theme.surfaceMuted;
            return (
              <Pressable
                key={t}
                onPress={() => {
                  setType(t);
                  setCategoryId("");
                }}
                style={[styles.typeBtn, { backgroundColor: bg }]}
              >
                <Text
                  style={{
                    fontWeight: "700",
                    textTransform: "capitalize",
                    color: active ? "#FFFFFF" : theme.textMuted,
                  }}
                >
                  {t}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <InputField
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Groceries, Salary, Electricity Bill"
        />

        <InputField
          label={`Amount (${currency})`}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0.00"
        />

        <InputField
          label="Date (YYYY-MM-DD)"
          value={transactionDate}
          onChangeText={setTransactionDate}
          placeholder="2026-12-15"
        />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => {
              const base = /^\d{4}-\d{2}-\d{2}$/.test(transactionDate)
                ? transactionDate
                : getLocalIsoDate();
              const [y, m, d] = base.split("-").map(Number);
              setTransactionDate(
                new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
              );
            }}
            style={[
              styles.chip,
              { backgroundColor: theme.surfaceMuted },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: "600", color: theme.text }}>
              -1 Day
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTransactionDate(getLocalIsoDate())}
            style={[
              styles.chip,
              { backgroundColor: theme.surfaceMuted },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: "600", color: theme.text }}>
              Today (IST)
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              const base = /^\d{4}-\d{2}-\d{2}$/.test(transactionDate)
                ? transactionDate
                : getLocalIsoDate();
              const [y, m, d] = base.split("-").map(Number);
              setTransactionDate(
                new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
              );
            }}
            style={[
              styles.chip,
              { backgroundColor: theme.surfaceMuted },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: "600", color: theme.text }}>
              +1 Day
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.subLabel, { color: theme.text }]}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => setCategoryId("")}
              style={[
                styles.chip,
                {
                  backgroundColor: !categoryId
                    ? theme.primary
                    : theme.surfaceMuted,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: !categoryId ? theme.primaryText : theme.text,
                }}
              >
                None
              </Text>
            </Pressable>
            {filteredCategories.map((cat) => {
              const selected = categoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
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
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        <Text style={[styles.subLabel, { color: theme.text }]}>
          Payment Method
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {PAYMENT_METHOD_OPTIONS.map((pm) => {
              const selected = paymentMethod === pm.value;
              return (
                <Pressable
                  key={pm.value}
                  onPress={() => setPaymentMethod(pm.value)}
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
                    {pm.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        <InputField
          label="Notes (optional)"
          value={description}
          onChangeText={setDescription}
          placeholder="Add optional memo..."
          multiline
        />

        <Text style={[styles.subLabel, { color: theme.text }]}>
          Receipt Attachment (max 5 MB)
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Camera"
              variant="outline"
              icon="camera-outline"
              loading={uploading}
              onPress={() => pickReceipt(true)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Gallery"
              variant="outline"
              icon="image-outline"
              loading={uploading}
              onPress={() => pickReceipt(false)}
            />
          </View>
        </View>

        {receiptPath ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label="Preview Receipt"
                variant="outline"
                icon="open-outline"
                onPress={handlePreviewReceipt}
              />
            </View>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label="Remove"
                variant="danger"
                icon="close-circle-outline"
                onPress={() => setReceiptPath(null)}
              />
            </View>
          </View>
        ) : null}

        <PrimaryButton
          label={isEditing ? "Save Changes" : "Add Transaction"}
          loading={saving}
          onPress={handleSubmit}
          icon="checkmark-circle-outline"
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32 },
  typeRow: { flexDirection: "row", gap: 10 },
  typeBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 10,
  },
  subLabel: { fontSize: 13, fontWeight: "600", marginTop: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
});
