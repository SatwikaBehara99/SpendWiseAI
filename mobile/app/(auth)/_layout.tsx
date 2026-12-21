import React from "react";
import { Stack } from "expo-router";
import { useAppTheme } from "@/context/ThemeContext";

export default function AuthLayout() {
  const { theme } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="signup" options={{ title: "Create Account" }} />
      <Stack.Screen name="verify-email" options={{ title: "Verify Email" }} />
      <Stack.Screen
        name="forgot-password"
        options={{ title: "Reset Password" }}
      />
      <Stack.Screen
        name="reset-password"
        options={{ title: "Set New Password" }}
      />
    </Stack>
  );
}
