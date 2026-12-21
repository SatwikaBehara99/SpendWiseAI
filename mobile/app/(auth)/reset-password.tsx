import React from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { useRouter } from "expo-router";
import { resetPasswordSchema } from "@shared/lib/validations/auth";
import { mapAuthErrorMessage } from "@shared/lib/auth/errors";
import { useAppTheme } from "@/context/ThemeContext";
import { getSupabaseClient } from "@/lib/supabase";
import {
  Card,
  InputField,
  PasswordVisibilityToggle,
  PrimaryButton,
  StatusBanner,
} from "@/components/ui";

export default function ResetPasswordScreen() {
  const { theme } = useAppTheme();
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string | undefined>>({});
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleUpdatePassword() {
    setErrorMsg(null);
    setFieldErrors({});
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });
      if (error) {
        setErrorMsg(mapAuthErrorMessage(error.message));
        return;
      }
      router.replace("/(tabs)/dashboard");
    } catch {
      setErrorMsg("Unable to update password right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { backgroundColor: theme.background },
      ]}
    >
      <Text style={[styles.heading, { color: theme.text }]}>
        Set new password
      </Text>
      <Text style={[styles.sub, { color: theme.textMuted }]}>
        Choose a strong password with uppercase, lowercase, and numeric characters.
      </Text>

      <Card>
        {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
        <InputField
          label="New password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          placeholder="8+ chars, upper, lower & number"
          error={fieldErrors.password}
          rightElement={
            <PasswordVisibilityToggle
              visible={showPassword}
              onToggle={() => setShowPassword((prev) => !prev)}
              label={showPassword ? "Hide new password" : "Show new password"}
            />
          }
        />
        <InputField
          label="Confirm password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry={!showConfirmPassword}
          placeholder="Repeat new password"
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
          label="Update Password"
          onPress={handleUpdatePassword}
          loading={loading}
          icon="key-outline"
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20 },
  heading: { fontSize: 22, fontWeight: "700" },
  sub: { fontSize: 13, marginTop: 6, marginBottom: 18 },
});
