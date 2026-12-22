import React from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useAppTheme } from "@/context/ThemeContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";

function RootNavigator() {
  const { theme } = useAppTheme();
  const {
    isLoading,
    isEmailVerified,
    session,
    recoveryRedirect,
    clearRecoveryRedirect,
  } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  React.useEffect(() => {
    if (isLoading) return;

    const hasVerifiedSession = Boolean(session && isEmailVerified);

    if (recoveryRedirect && hasVerifiedSession) {
      clearRecoveryRedirect();
      router.replace("/(auth)/reset-password");
      return;
    }

    const segmentList = segments as string[];
    const inAuthGroup = segmentList[0] === "(auth)";
    const inAuthCallback = segmentList[0] === "auth";
    const currentLeaf = segmentList[1];
    if (!hasVerifiedSession && !inAuthGroup && !inAuthCallback) {
      router.replace("/(auth)/login");
    } else if (
      hasVerifiedSession &&
      inAuthGroup &&
      currentLeaf !== "reset-password"
    ) {
      router.replace("/(tabs)/dashboard");
    }
  }, [
    isLoading,
    isEmailVerified,
    session,
    segments,
    recoveryRedirect,
    clearRecoveryRedirect,
    router,
  ]);

  return (
    <>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="transaction-form"
          options={{
            presentation: "modal",
            title: "Transaction",
          }}
        />
        <Stack.Screen name="categories" options={{ title: "Categories" }} />
        <Stack.Screen
          name="bills"
          options={{ title: "Bills & Subscriptions" }}
        />
        <Stack.Screen name="insights" options={{ title: "AI Insights" }} />
        <Stack.Screen
          name="settings"
          options={{ title: "Family & Settings" }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
