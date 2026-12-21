import React from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { forgotPasswordSchema } from "@shared/lib/validations/auth";
import { mapAuthErrorMessage } from "@shared/lib/auth/errors";
import { useAppTheme } from "@/context/ThemeContext";
import { ANDROID_RESET_CALLBACK_URL } from "@/lib/auth-redirect";
import { getSupabaseClient } from "@/lib/supabase";
import { Card, InputField, PrimaryButton, StatusBanner } from "@/components/ui";

export default function ForgotPasswordScreen() {
  const { theme } = useAppTheme();
  const [email, setEmail] = React.useState("");
  const [emailErr, setEmailErr] = React.useState<string | undefined>();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function handleResetRequest() {
    setErrorMsg(null);
    setEmailErr(undefined);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailErr(parsed.error.flatten().fieldErrors.email?.[0]);
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        { redirectTo: ANDROID_RESET_CALLBACK_URL }
      );
      if (error) {
        setErrorMsg(mapAuthErrorMessage(error.message));
        return;
      }
      setSentTo(parsed.data.email);
    } catch {
      setErrorMsg("Unable to send reset link right now.");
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
        Forgot your password?
      </Text>
      <Text style={[styles.sub, { color: theme.textMuted }]}>
        Enter your email address and we will send a secure password recovery link.
      </Text>

      <Card>
        {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
        {sentTo ? (
          <StatusBanner
            kind="success"
            message={`Recovery email sent to ${sentTo}. Open the link on this device to choose a new password.`}
          />
        ) : (
          <>
            <InputField
              label="Account email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="name@example.com"
              error={emailErr}
            />
            <PrimaryButton
              label="Send Recovery Link"
              onPress={handleResetRequest}
              loading={loading}
              icon="mail-outline"
            />
          </>
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20 },
  heading: { fontSize: 22, fontWeight: "700" },
  sub: { fontSize: 13, marginTop: 6, marginBottom: 18, lineHeight: 19 },
});
