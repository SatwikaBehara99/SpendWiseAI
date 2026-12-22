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
import { signUpSchema } from "@shared/lib/validations/auth";
import { mapAuthErrorMessage } from "@shared/lib/auth/errors";
import { isUserEmailVerified } from "@shared/lib/auth/routes";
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

export default function SignupScreen() {
  const { theme } = useAppTheme();
  const router = useRouter();

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string | undefined>>({});
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const submitLockRef = React.useRef(false);

  async function handleSignup() {
    if (submitLockRef.current || isSubmitting) return;
    setErrorMsg(null);
    setFieldErrors({});

    const parsed = signUpSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        fullName: flat.fullName?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    if (!isSupabaseConfigured()) {
      setErrorMsg("Configure Supabase environment variables in mobile/.env.");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: { full_name: parsed.data.fullName },
          emailRedirectTo: ANDROID_AUTH_CALLBACK_URL,
        },
      });

      if (error) {
        setErrorMsg(mapAuthErrorMessage(error.message, error.code));
        return;
      }

      if (data.session) {
        if (!isUserEmailVerified(data.user)) {
          await supabase.auth.signOut();
          router.replace({
            pathname: "/(auth)/verify-email",
            params: { email: parsed.data.email },
          });
          return;
        }
        router.replace("/(tabs)/dashboard");
        return;
      }

      if (data.user?.identities && data.user.identities.length === 0) {
        setErrorMsg(
          "An account with this email already exists. Please sign in instead."
        );
        return;
      }

      router.replace({
        pathname: "/(auth)/verify-email",
        params: { email: parsed.data.email },
      });
    } catch {
      setErrorMsg("Network error creating account.");
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.heading, { color: theme.text }]}>
          Create your workspace
        </Text>
        <Text style={[styles.subheading, { color: theme.textMuted }]}>
          Your Personal Finance workspace is provisioned automatically by PostgreSQL triggers.
        </Text>

        <Card>
          {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
          <InputField
            label="Full name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Aarav Sharma"
            error={fieldErrors.fullName}
          />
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
            placeholder="8+ chars, upper, lower & number"
            error={fieldErrors.password}
            rightElement={
              <PasswordVisibilityToggle
                visible={showPassword}
                onToggle={() => setShowPassword((prev) => !prev)}
                label={showPassword ? "Hide password" : "Show password"}
              />
            }
          />
          <InputField
            label="Confirm password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirmPassword}
            placeholder="Repeat password"
            error={fieldErrors.confirmPassword}
            rightElement={
              <PasswordVisibilityToggle
                visible={showConfirmPassword}
                onToggle={() => setShowConfirmPassword((prev) => !prev)}
                label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
              />
            }
          />

          <PrimaryButton
            label="Create Account"
            onPress={handleSignup}
            loading={isSubmitting}
            icon="person-add-outline"
          />

          <View style={{ marginTop: 14, alignItems: "center" }}>
            <Link href="/(auth)/login" asChild>
              <Pressable>
                <Text style={{ fontSize: 13, fontWeight: "600", color: theme.primary }}>
                  Already have an account? Sign in
                </Text>
              </Pressable>
            </Link>
          </View>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 20 },
  heading: { fontSize: 24, fontWeight: "700" },
  subheading: { fontSize: 13, marginTop: 6, marginBottom: 18, lineHeight: 19 },
});
