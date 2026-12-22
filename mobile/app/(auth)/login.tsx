import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { loginSchema } from "@shared/lib/validations/auth";
import {
  extractRateLimitCooldownSeconds,
  mapAuthErrorMessage,
} from "@shared/lib/auth/errors";
import {
  EMAIL_VERIFICATION_REQUIRED_MESSAGE,
  isUserEmailVerified,
} from "@shared/lib/auth/routes";
import { useAppTheme } from "@/context/ThemeContext";
import { ANDROID_AUTH_CALLBACK_URL } from "@/lib/auth-redirect";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import {
  Card,
  InputField,
  PasswordVisibilityToggle,
  PrimaryButton,
  StatusBanner,
} from "@/components/ui";

export default function LoginScreen() {
  const { theme, toggleTheme } = useAppTheme();
  const router = useRouter();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{
    email?: string;
    password?: string;
  }>({});
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);
  const [needsConfirm, setNeedsConfirm] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isResending, setIsResending] = React.useState(false);
  const [resendCooldown, setResendCooldown] = React.useState(0);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  async function handleLogin() {
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsConfirm(false);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    if (!isSupabaseConfigured()) {
      setErrorMsg("Configure EXPO_PUBLIC_SUPABASE_URL & KEY in mobile/.env.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        if (
          error.message.toLowerCase().includes("email not confirmed") ||
          error.code === "email_not_confirmed"
        ) {
          setNeedsConfirm(true);
        }
        setErrorMsg(mapAuthErrorMessage(error.message, error.code));
        return;
      }

      if (data.session && !isUserEmailVerified(data.user)) {
        await supabase.auth.signOut();
        setNeedsConfirm(true);
        setErrorMsg(EMAIL_VERIFICATION_REQUIRED_MESSAGE);
        return;
      }

      router.replace("/(tabs)/dashboard");
    } catch {
      setErrorMsg("Network error connecting to Supabase authentication.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendConfirmation() {
    if (isResending || resendCooldown > 0) return;
    const clean = email.trim().toLowerCase();
    if (!clean.includes("@")) {
      setFieldErrors({ email: "Enter your email address first." });
      return;
    }
    setIsResending(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: clean,
        options: { emailRedirectTo: ANDROID_AUTH_CALLBACK_URL },
      });
      if (error) {
        setErrorMsg(mapAuthErrorMessage(error.message, error.code));
        const cooldown = extractRateLimitCooldownSeconds(
          error.message,
          error.code
        );
        if (cooldown) {
          setResendCooldown(cooldown);
        }
      } else {
        setInfoMsg(`Verification email resent to ${clean}.`);
        setResendCooldown(60);
      }
    } finally {
      setIsResending(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topRow}>
            <View style={styles.brandRow}>
              <View
                style={[styles.logoBox, { backgroundColor: theme.primary }]}
              >
                <Ionicons
                  name="wallet-outline"
                  size={20}
                  color={theme.primaryText}
                />
              </View>
              <Text style={[styles.brandName, { color: theme.text }]}>
                SpendWise AI
              </Text>
            </View>
            <Pressable onPress={toggleTheme} style={styles.themeBtn}>
              <Ionicons
                name={theme.isDark ? "sunny-outline" : "moon-outline"}
                size={20}
                color={theme.text}
              />
            </Pressable>
          </View>

          <Text style={[styles.heading, { color: theme.text }]}>
            Welcome back
          </Text>
          <Text style={[styles.subheading, { color: theme.textMuted }]}>
            Sign in to your personal and family workspaces in ₹ INR.
          </Text>

          <Card>
            {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
            {infoMsg ? <StatusBanner kind="success" message={infoMsg} /> : null}

            <InputField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="name@example.com"
              error={fieldErrors.email}
            />

            <InputField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholder="Enter password"
              error={fieldErrors.password}
              rightElement={
                <PasswordVisibilityToggle
                  visible={showPassword}
                  onToggle={() => setShowPassword((prev) => !prev)}
                  label={showPassword ? "Hide password" : "Show password"}
                />
              }
            />

            <View style={styles.forgotRow}>
              <Link href="/(auth)/forgot-password" asChild>
                <Pressable>
                  <Text style={[styles.linkText, { color: theme.primary }]}>
                    Forgot password?
                  </Text>
                </Pressable>
              </Link>
            </View>

            <PrimaryButton
              label="Sign In"
              onPress={handleLogin}
              loading={isSubmitting}
              icon="log-in-outline"
            />

            {needsConfirm ? (
              <View style={{ marginTop: 10, gap: 8 }}>
                <PrimaryButton
                  label={
                    resendCooldown > 0
                      ? `Resend in ${resendCooldown}s`
                      : "Resend confirmation email"
                  }
                  variant="outline"
                  onPress={handleResendConfirmation}
                  loading={isResending}
                  disabled={resendCooldown > 0}
                  icon="mail-outline"
                />
                <PrimaryButton
                  label="Open Verification Screen"
                  variant="outline"
                  onPress={() =>
                    router.push({
                      pathname: "/(auth)/verify-email",
                      params: { email: email.trim().toLowerCase() },
                    })
                  }
                  icon="open-outline"
                />
              </View>
            ) : null}
          </Card>

          <View style={styles.footerRow}>
            <Text style={{ color: theme.textMuted, fontSize: 14 }}>
              New to SpendWise AI?{" "}
            </Text>
            <Link href="/(auth)/signup" asChild>
              <Pressable>
                <Text
                  style={[
                    styles.linkText,
                    { color: theme.primary, fontSize: 14 },
                  ]}
                >
                  Create account
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    flexGrow: 1,
    padding: 20,
    justifyContent: "center",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: {
    fontSize: 18,
    fontWeight: "700",
  },
  themeBtn: {
    padding: 8,
  },
  heading: {
    fontSize: 26,
    fontWeight: "700",
  },
  subheading: {
    fontSize: 14,
    marginTop: 6,
    marginBottom: 20,
  },
  forgotRow: {
    alignItems: "flex-end",
    marginBottom: 16,
  },
  linkText: {
    fontSize: 13,
    fontWeight: "600",
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 22,
  },
});
