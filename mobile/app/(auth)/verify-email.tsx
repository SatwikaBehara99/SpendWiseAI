import React from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  extractRateLimitCooldownSeconds,
  mapAuthErrorMessage,
} from "@shared/lib/auth/errors";
import {
  EMAIL_VERIFICATION_REQUIRED_MESSAGE,
  isUserEmailVerified,
} from "@shared/lib/auth/routes";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { ANDROID_AUTH_CALLBACK_URL } from "@/lib/auth-redirect";
import { getSupabaseClient } from "@/lib/supabase";
import {
  Card,
  InputField,
  PasswordVisibilityToggle,
  PrimaryButton,
  StatusBanner,
} from "@/components/ui";

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const { theme } = useAppTheme();
  const { session, refreshWorkspaceContext } = useAuth();
  const router = useRouter();

  const [email, setEmail] = React.useState(
    (params.email ?? "").trim().toLowerCase()
  );
  const [editingEmail, setEditingEmail] = React.useState(false);
  const [passwordCheck, setPasswordCheck] = React.useState("");
  const [showPasswordCheck, setShowPasswordCheck] = React.useState(false);
  const [showPasswordPrompt, setShowPasswordPrompt] = React.useState(false);

  const [isResending, setIsResending] = React.useState(false);
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const [isChecking, setIsChecking] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  React.useEffect(() => {
    if (isUserEmailVerified(session?.user)) {
      router.replace("/(tabs)/dashboard");
    }
  }, [session, router]);

  async function handleResendVerification(bypassCooldown = false) {
    if (isResending || (!bypassCooldown && resendCooldown > 0)) return;
    const target = email.trim().toLowerCase();
    if (!target || !target.includes("@")) {
      setErrorMsg("Enter a valid email address first.");
      return;
    }

    setIsResending(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: target,
        options: {
          emailRedirectTo: ANDROID_AUTH_CALLBACK_URL,
        },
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
        setResendCooldown(60);
        setInfoMsg(
          `Verification link sent to ${target}. Open it on this device to sign in automatically.`
        );
      }
    } catch {
      setErrorMsg("Unable to resend verification email right now.");
    } finally {
      setIsResending(false);
    }
  }

  async function handleOpenEmailApp() {
    setErrorMsg(null);
    try {
      const supported = await Linking.canOpenURL("mailto:");
      if (supported) {
        await Linking.openURL("mailto:");
      } else {
        setInfoMsg(
          "Please open your Gmail, Outlook, or email app manually and tap the confirmation link."
        );
      }
    } catch {
      setInfoMsg(
        "Please open your email app manually and tap the confirmation link."
      );
    }
  }

  async function handleCheckStatus() {
    setIsChecking(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const supabase = getSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.user?.email_confirmed_at) {
        await refreshWorkspaceContext();
        router.replace("/(tabs)/dashboard");
        return;
      }

      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed.session?.user?.email_confirmed_at) {
        await refreshWorkspaceContext();
        router.replace("/(tabs)/dashboard");
        return;
      }

      if (showPasswordPrompt && passwordCheck.length > 0 && email.trim()) {
        const { data: signInData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password: passwordCheck,
          });
        if (signInError) {
          setErrorMsg(mapAuthErrorMessage(signInError.message, signInError.code));
          return;
        }
        if (signInData.session) {
          if (!isUserEmailVerified(signInData.user)) {
            await supabase.auth.signOut();
            setErrorMsg(EMAIL_VERIFICATION_REQUIRED_MESSAGE);
            return;
          }
          await refreshWorkspaceContext();
          router.replace("/(tabs)/dashboard");
          return;
        }
      }

      setShowPasswordPrompt(true);
      setInfoMsg(
        "If you tapped the verification link on this device, wait a second for SpendWise AI to open. If you verified your email in another browser/device, enter your password below to sign in cleanly."
      );
    } catch {
      setErrorMsg("Unable to verify session status right now.");
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.iconHeader}>
        <View
          style={[styles.iconCircle, { backgroundColor: theme.primarySoft }]}
        >
          <Ionicons
            name="mail-unread-outline"
            size={30}
            color={theme.primary}
          />
        </View>
        <Text style={[styles.heading, { color: theme.text }]}>
          Account created! Please verify your email to continue.
        </Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>
          {email
            ? `We sent a confirmation link to ${email}. Tap the link on this phone to activate your workspace and sign in automatically.`
            : "Tap the confirmation link in your email inbox to activate your workspace."}
        </Text>
      </View>

      <Card style={{ gap: 10 }}>
        {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
        {infoMsg ? <StatusBanner kind="success" message={infoMsg} /> : null}

        {editingEmail ? (
          <View style={{ gap: 8 }}>
            <InputField
              label="Verification email"
              value={email}
              onChangeText={(next) => {
                setEmail(next);
                setResendCooldown(0);
              }}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="name@example.com"
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Update & Resend"
                  onPress={() => {
                    setEditingEmail(false);
                    void handleResendVerification(true);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Use Different Signup Email"
                  variant="outline"
                  onPress={() => router.replace("/(auth)/signup")}
                />
              </View>
            </View>
          </View>
        ) : null}

        {showPasswordPrompt ? (
          <InputField
            label="Password (if verified on another device)"
            value={passwordCheck}
            onChangeText={setPasswordCheck}
            secureTextEntry={!showPasswordCheck}
            placeholder="Enter your password to continue"
            rightElement={
              <PasswordVisibilityToggle
                visible={showPasswordCheck}
                onToggle={() => setShowPasswordCheck((prev) => !prev)}
                label={showPasswordCheck ? "Hide password" : "Show password"}
              />
            }
          />
        ) : null}

        <PrimaryButton
          label={
            showPasswordPrompt
              ? "Verify & Continue to Dashboard"
              : "Check Verification Status"
          }
          icon="checkmark-circle-outline"
          loading={isChecking}
          onPress={handleCheckStatus}
        />

        <PrimaryButton
          label="Open Email App"
          variant="outline"
          icon="mail-open-outline"
          onPress={handleOpenEmailApp}
        />

        <PrimaryButton
          label={
            resendCooldown > 0
              ? `Resend Available in ${resendCooldown}s`
              : "Resend Verification Email"
          }
          variant="outline"
          icon="refresh-outline"
          loading={isResending}
          disabled={resendCooldown > 0}
          onPress={() => {
            void handleResendVerification(false);
          }}
        />

        <View style={styles.linksRow}>
          <Pressable onPress={() => setEditingEmail((prev) => !prev)}>
            <Text style={[styles.linkText, { color: theme.primary }]}>
              {editingEmail ? "Cancel edit" : "Change email address"}
            </Text>
          </Pressable>

          <Pressable onPress={() => router.replace("/(auth)/login")}>
            <Text style={[styles.linkText, { color: theme.textMuted }]}>
              Sign in with another account
            </Text>
          </Pressable>
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    padding: 20,
    justifyContent: "center",
    gap: 18,
  },
  iconHeader: {
    alignItems: "center",
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  heading: {
    fontSize: 21,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 28,
  },
  sub: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 19,
  },
  linksRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 6,
  },
  linkText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
