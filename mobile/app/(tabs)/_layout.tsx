import React from "react";
import { Platform, Pressable } from "react-native";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";

export default function TabsLayout() {
  const { theme, toggleTheme } = useAppTheme();
  const { activeWorkspace } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(
    insets.bottom,
    Platform.OS === "android" ? 10 : 8
  );

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: theme.tabBar,
          borderTopColor: theme.border,
          height: 58 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        headerRight: () => (
          <>
            <Pressable
              onPress={toggleTheme}
              style={{ paddingHorizontal: 10, paddingVertical: 6 }}
              accessibilityLabel="Toggle theme"
            >
              <Ionicons
                name={theme.isDark ? "sunny-outline" : "moon-outline"}
                size={20}
                color={theme.text}
              />
            </Pressable>
            <Pressable
              onPress={() => router.push("/settings")}
              style={{ paddingRight: 14, paddingLeft: 4, paddingVertical: 6 }}
              accessibilityLabel="Workspace and settings"
            >
              <Ionicons
                name="people-outline"
                size={20}
                color={theme.text}
              />
            </Pressable>
          </>
        ),
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: activeWorkspace?.name ?? "Dashboard",
          tabBarLabel: "Dashboard",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="grid-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: "Transactions",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="swap-horizontal-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="budgets"
        options={{
          title: "Budgets",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="pie-chart-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: "Analytics",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="trending-up-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "Workspace Hub",
          tabBarLabel: "More",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="apps-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
