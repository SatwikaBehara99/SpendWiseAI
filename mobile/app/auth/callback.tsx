import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { Card, PrimaryButton, StatusBanner } from "@/components/ui";

export default function AuthCallbackScreen() {
  const { theme } = useAppTheme();
  const {
    session,
    isEmailVerified,
    isProcessingCallback,
    authCallbackError,
    recoveryRedirect,
    clearCallbackError,
  } = useAuth();
  const router = useRouter();

  if (session && recoveryRedirect) {
    return <Redirect href="/(auth)/reset-password" />;
  }

  if (session && isEmailVerified && !isProcessingCallback) {
    return <Redirect href="/(tabs)/dashboard" />;
  }

  if (authCallbackError && !isProcessingCallback) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: theme.background, padding: 20 },
        ]}
      >
        <Card style={{ width: "100%", gap: 12 }}>
          <Text style={[styles.title, { color: theme.text }]}>
            Verification link failed
          </Text>
          <StatusBanner kind="error" message={authCallbackError} />
          <PrimaryButton
            label="Back to Sign In"
            onPress={() => {
              clearCallbackError();
              router.replace("/(auth)/login");
            }}
          />
          <PrimaryButton
            label="Resend Verification"
            variant="outline"
            onPress={() => {
              clearCallbackError();
              router.replace("/(auth)/verify-email");
            }}
          />
        </Card>
      </View>
    );
  }

  return (
    <View style={[styles.centered, { backgroundColor: theme.background }]}>
      <ActivityIndicator size="large" color={theme.primary} />
      <Text style={[styles.title, { color: theme.text, marginTop: 14 }]}>
        Verifying your account...
      </Text>
      <Text style={[styles.subtitle, { color: theme.textMuted }]}>
        Completing secure sign-in and loading your workspace.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
    textAlign: "center",
  },
});
