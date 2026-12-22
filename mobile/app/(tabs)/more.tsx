import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { BadgePill, Card, PrimaryButton } from "@/components/ui";

const MENU_ITEMS: Array<{
  title: string;
  subtitle: string;
  route: "/bills" | "/categories" | "/insights" | "/settings";
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  {
    title: "Bills & Subscriptions",
    subtitle: "Due dates, recurring estimates, Mark Paid & local reminders",
    route: "/bills",
    icon: "calendar-outline",
  },
  {
    title: "Categories",
    subtitle: "System & custom workspace income/expense tags",
    route: "/categories",
    icon: "pricetag-outline",
  },
  {
    title: "AI Spending Insights",
    subtitle: "Server-side Google Gemini analysis via secure Bearer JWT",
    route: "/insights",
    icon: "sparkles-outline",
  },
  {
    title: "Family & Settings",
    subtitle: "Workspaces, invitations, INR defaults & Light/Dark theme",
    route: "/settings",
    icon: "settings-outline",
  },
];

export default function MoreScreen() {
  const { theme } = useAppTheme();
  const { activeWorkspace, profile, user, currency, signOut } = useAuth();
  const router = useRouter();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.scroll}
    >
      <Card style={{ gap: 8 }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: theme.text }]}>
              {profile?.full_name || user?.email || "Account"}
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              {user?.email}
            </Text>
          </View>
          <BadgePill label={activeWorkspace?.role ?? "member"} />
        </View>
        <Text style={{ fontSize: 13, color: theme.textMuted }}>
          Active workspace:{" "}
          <Text style={{ fontWeight: "700", color: theme.text }}>
            {activeWorkspace?.name ?? "None"}
          </Text>{" "}
          ({currency})
        </Text>
      </Card>

      <View style={{ gap: 10 }}>
        {MENU_ITEMS.map((item) => (
          <Pressable
            key={item.route}
            onPress={() => router.push(item.route)}
            style={({ pressed }) => [
              styles.menuCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.iconWrap,
                { backgroundColor: theme.primarySoft },
              ]}
            >
              <Ionicons name={item.icon} size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: theme.text }]}>
                {item.title}
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                {item.subtitle}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.textMuted}
            />
          </Pressable>
        ))}
      </View>

      <PrimaryButton
        label="Sign Out"
        variant="outline"
        icon="log-out-outline"
        onPress={signOut}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 14, paddingBottom: 24 },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  name: { fontSize: 16, fontWeight: "700" },
  menuCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  menuTitle: { fontSize: 15, fontWeight: "600" },
});
