import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "@/context/ThemeContext";

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const { theme } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
  icon,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "outline" | "danger";
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { theme } = useAppTheme();
  const isDisabled = disabled || loading;

  const bgColor =
    variant === "primary"
      ? theme.primary
      : variant === "danger"
        ? theme.expense
        : "transparent";
  const textColor =
    variant === "outline"
      ? theme.text
      : variant === "danger"
        ? "#FFFFFF"
        : theme.primaryText;
  const borderColor = variant === "outline" ? theme.border : bgColor;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bgColor,
          borderColor,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {icon ? (
            <Ionicons
              name={icon}
              size={16}
              color={textColor}
              style={{ marginRight: 6 }}
            />
          ) : null}
          <Text style={[styles.buttonText, { color: textColor }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function InputField({
  label,
  error,
  rightElement,
  ...props
}: TextInputProps & {
  label: string;
  error?: string;
  rightElement?: React.ReactNode;
}) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: theme.surfaceMuted,
            borderColor: error ? theme.expense : theme.border,
          },
        ]}
      >
        <TextInput
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { color: theme.text }]}
          {...props}
        />
        {rightElement}
      </View>
      {error ? (
        <Text style={[styles.errorText, { color: theme.expense }]}>{error}</Text>
      ) : null}
    </View>
  );
}

/**
 * Accessible 44x44dp eye toggle for password fields so each field toggles independently.
 */
export function PasswordVisibilityToggle({
  visible,
  onToggle,
  label,
}: {
  visible: boolean;
  onToggle: () => void;
  label: string;
}) {
  const { theme } = useAppTheme();
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ checked: visible }}
      style={({ pressed }) => [
        styles.eyeButton,
        { opacity: pressed ? 0.65 : 1 },
      ]}
    >
      <Ionicons
        name={visible ? "eye-off-outline" : "eye-outline"}
        size={20}
        color={theme.textMuted}
      />
    </Pressable>
  );
}

export function StatusBanner({
  kind,
  message,
}: {
  kind: "error" | "success" | "info";
  message: string;
}) {
  const { theme } = useAppTheme();
  const bg =
    kind === "error"
      ? theme.expenseSoft
      : kind === "success"
        ? theme.incomeSoft
        : theme.warningSoft;
  const fg =
    kind === "error"
      ? theme.expense
      : kind === "success"
        ? theme.income
        : theme.warning;
  const iconName =
    kind === "error"
      ? "alert-circle-outline"
      : kind === "success"
        ? "checkmark-circle-outline"
        : "information-circle-outline";

  return (
    <View style={[styles.banner, { backgroundColor: bg, borderColor: fg }]}>
      <Ionicons name={iconName} size={18} color={fg} />
      <Text style={[styles.bannerText, { color: fg }]}>{message}</Text>
    </View>
  );
}

export function SkeletonBlock({
  height = 88,
  style,
}: {
  height?: number;
  style?: ViewStyle;
}) {
  const { theme } = useAppTheme();
  return (
    <View
      style={[
        styles.skeleton,
        { height, backgroundColor: theme.surfaceMuted },
        style,
      ]}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <Card style={styles.emptyCard}>
      <View
        style={[
          styles.emptyIconCircle,
          { backgroundColor: theme.surfaceMuted },
        ]}
      >
        <Ionicons name={icon} size={24} color={theme.textMuted} />
      </View>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <View style={{ marginTop: 14, width: "100%" }}>
          <PrimaryButton label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </Card>
  );
}

export function BadgePill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "income" | "expense" | "warning";
}) {
  const { theme } = useAppTheme();
  const bg =
    tone === "income"
      ? theme.incomeSoft
      : tone === "expense"
        ? theme.expenseSoft
        : tone === "warning"
          ? theme.warningSoft
          : theme.surfaceMuted;
  const fg =
    tone === "income"
      ? theme.income
      : tone === "expense"
        ? theme.expense
        : tone === "warning"
          ? theme.warning
          : theme.textMuted;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  button: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  fieldGroup: {
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6,
  },
  inputWrap: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  eyeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -8,
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
  },
  banner: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 12,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  skeleton: {
    borderRadius: 14,
    width: "100%",
    opacity: 0.7,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 28,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "capitalize",
  },
});
