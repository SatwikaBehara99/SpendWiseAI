import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { Card, StatusBanner } from "@/components/ui";

export default function IndexScreen() {
  const { configured, isLoading, session } = useAuth();
  const { theme } = useAppTheme();

  if (!configured) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: theme.background, padding: 20 },
        ]}
      >
        <Card>
          <Text style={[styles.title, { color: theme.text }]}>
            SpendWise AI Setup Required
          </Text>
          <View style={{ marginTop: 12 }}>
            <StatusBanner
              kind="info"
              message="Copy mobile/.env.example to mobile/.env and set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (EXPO_PUBLIC_API_URL is optional until the web API is deployed)."
            />
          </View>
        </Card>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Restoring encrypted session...
        </Text>
      </View>
    );
  }

  return (
    <Redirect href={session ? "/(tabs)/dashboard" : "/(auth)/login"} />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  subtitle: {
    marginTop: 12,
    fontSize: 13,
  },
});
