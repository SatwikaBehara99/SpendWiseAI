import React from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  createWorkspaceSchema,
  CURRENCY_OPTIONS,
  inviteMemberSchema,
  profileUpdateSchema,
} from "@shared/lib/validations/workspace";
import type { WorkspaceInvitationRow } from "@shared/types/database";
import { useAuth } from "@/context/AuthContext";
import { useAppTheme } from "@/context/ThemeContext";
import { resolveWorkspaceCurrency } from "@/lib/currency";
import {
  fetchWorkspaceMembersAndInvites,
  type MobileWorkspaceMember,
} from "@/lib/finance";
import { getSupabaseClient } from "@/lib/supabase";
import {
  BadgePill,
  Card,
  InputField,
  PrimaryButton,
  StatusBanner,
} from "@/components/ui";

export default function SettingsScreen() {
  const { theme, mode, setMode } = useAppTheme();
  const insets = useSafeAreaInsets();
  const {
    user,
    profile,
    workspaces,
    activeWorkspace,
    switchWorkspace,
    refreshWorkspaceContext,
    signOut,
  } = useAuth();

  const [fullName, setFullName] = React.useState(profile?.full_name ?? "");
  const [defaultCurrency, setDefaultCurrency] = React.useState(
    resolveWorkspaceCurrency(profile?.default_currency)
  );
  const [familyName, setFamilyName] = React.useState("");
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<
    "member" | "admin" | "viewer"
  >("member");
  const [members, setMembers] = React.useState<MobileWorkspaceMember[]>([]);
  const [incomingInvites, setIncomingInvites] = React.useState<
    WorkspaceInvitationRow[]
  >([]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? "");
    setDefaultCurrency(resolveWorkspaceCurrency(profile.default_currency));
  }, [profile]);

  const loadSettings = React.useCallback(async () => {
    if (!activeWorkspace || !user) return;
    const canViewSent =
      activeWorkspace.type === "family" &&
      (activeWorkspace.role === "owner" || activeWorkspace.role === "admin");
    try {
      const res = await fetchWorkspaceMembersAndInvites({
        workspaceId: activeWorkspace.id,
        userEmail: user.email ?? "",
        canViewSentInvites: canViewSent,
      });
      setMembers(res.members);
      setIncomingInvites(res.incomingInvitations);
    } catch {
      // Non-fatal
    }
  }, [activeWorkspace, user]);

  useFocusEffect(
    React.useCallback(() => {
      void loadSettings();
    }, [loadSettings])
  );

  async function handleSaveProfile() {
    if (!user) return;
    const parsed = profileUpdateSchema.safeParse({
      fullName,
      defaultCurrency,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Invalid profile values.");
      return;
    }

    setBusy("profile");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: parsed.data.fullName,
          default_currency: parsed.data.defaultCurrency,
        })
        .eq("id", user.id);
      if (error) throw error;
      await refreshWorkspaceContext();
      setStatusMsg("Profile preferences updated.");
    } catch {
      setErrorMsg("Unable to update profile.");
    } finally {
      setBusy(null);
    }
  }

  async function handleCreateFamily() {
    if (!user) return;
    const parsed = createWorkspaceSchema.safeParse({
      name: familyName,
      currency: defaultCurrency,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Invalid family name.");
      return;
    }

    setBusy("family");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from("workspaces")
        .insert({
          name: parsed.data.name,
          type: "family",
          currency: parsed.data.currency,
          created_by: user.id,
        })
        .select("id")
        .single();
      if (error || !data) throw error;
      setFamilyName("");
      await refreshWorkspaceContext();
      await switchWorkspace(data.id);
      setStatusMsg("Family workspace created and activated.");
    } catch {
      setErrorMsg("Could not create family workspace.");
    } finally {
      setBusy(null);
    }
  }

  async function handleInviteMember() {
    if (!activeWorkspace || !user) return;
    const parsed = inviteMemberSchema.safeParse({
      email: inviteEmail,
      role: inviteRole,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Invalid invite email.");
      return;
    }

    setBusy("invite");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { error } = await supabase.from("workspace_invitations").insert({
        workspace_id: activeWorkspace.id,
        email: parsed.data.email,
        role: parsed.data.role,
        invited_by: user.id,
      });
      if (error) throw error;
      setInviteEmail("");
      setStatusMsg(`Invitation sent for ${parsed.data.email}.`);
      await loadSettings();
    } catch {
      setErrorMsg("Unable to create invitation.");
    } finally {
      setBusy(null);
    }
  }

  async function handleAcceptInvite(token: string) {
    setBusy("accept");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { data: wsId, error } = await supabase.rpc(
        "accept_workspace_invitation",
        { invite_token: token }
      );
      if (error || !wsId) throw error;
      await refreshWorkspaceContext();
      await switchWorkspace(wsId);
      await loadSettings();
      setStatusMsg("Joined family workspace!");
    } catch {
      setErrorMsg("Unable to accept invitation.");
    } finally {
      setBusy(null);
    }
  }

  async function handleRemoveMember(member: MobileWorkspaceMember) {
    if (!activeWorkspace) return;
    Alert.alert("Remove member", `Remove ${member.email} from workspace?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            const supabase = getSupabaseClient();
            const { error } = await supabase
              .from("workspace_members")
              .delete()
              .eq("id", member.id);
            if (error) {
              setErrorMsg("Unable to remove member.");
              return;
            }
            setStatusMsg(`${member.email} removed from workspace.`);
            await loadSettings();
          } catch {
            setErrorMsg("Unable to remove member.");
          }
        },
      },
    ]);
  }

  const isFamilyAdmin =
    activeWorkspace?.type === "family" &&
    (activeWorkspace.role === "owner" || activeWorkspace.role === "admin");

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: 24 + insets.bottom },
      ]}
    >
      {errorMsg ? <StatusBanner kind="error" message={errorMsg} /> : null}
      {statusMsg ? <StatusBanner kind="success" message={statusMsg} /> : null}

      <Card style={{ gap: 10 }}>
        <Text style={[styles.title, { color: theme.text }]}>Appearance</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["system", "light", "dark"] as const).map((t) => {
            const active = mode === t;
            return (
              <Pressable
                key={t}
                onPress={() => setMode(t)}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active
                      ? theme.primary
                      : theme.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    textTransform: "capitalize",
                    color: active ? theme.primaryText : theme.text,
                  }}
                >
                  {t}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={[styles.title, { color: theme.text }]}>
          Profile & Currency
        </Text>
        <InputField
          label="Full name"
          value={fullName}
          onChangeText={setFullName}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {CURRENCY_OPTIONS.map((c) => {
              const active = defaultCurrency === c.value;
              return (
                <Pressable
                  key={c.value}
                  onPress={() => setDefaultCurrency(c.value)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? theme.primary
                        : theme.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: active ? theme.primaryText : theme.text,
                    }}
                  >
                    {c.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
        <PrimaryButton
          label="Save Profile"
          loading={busy === "profile"}
          onPress={handleSaveProfile}
        />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={[styles.title, { color: theme.text }]}>
          Workspaces ({workspaces.length})
        </Text>
        {workspaces.map((ws) => {
          const active = ws.id === activeWorkspace?.id;
          return (
            <Pressable
              key={ws.id}
              onPress={() => switchWorkspace(ws.id)}
              style={[
                styles.wsItem,
                {
                  borderColor: active ? theme.primary : theme.border,
                  backgroundColor: active ? theme.primarySoft : theme.surfaceMuted,
                },
              ]}
            >
              <View>
                <Text style={{ fontSize: 14, fontWeight: "700", color: theme.text }}>
                  {ws.name}
                </Text>
                <Text style={{ fontSize: 12, color: theme.textMuted }}>
                  {ws.type} · {ws.role} · {resolveWorkspaceCurrency(ws.currency)}
                </Text>
              </View>
              {active ? <BadgePill label="Active" tone="income" /> : null}
            </Pressable>
          );
        })}

        <InputField
          label="Create Family Workspace"
          value={familyName}
          onChangeText={setFamilyName}
          placeholder="e.g. Patro Household"
        />
        <PrimaryButton
          label="Create Family Workspace"
          variant="outline"
          loading={busy === "family"}
          onPress={handleCreateFamily}
        />
      </Card>

      {incomingInvites.length > 0 ? (
        <Card style={{ gap: 10 }}>
          <Text style={[styles.title, { color: theme.text }]}>
            Pending Invitations ({incomingInvites.length})
          </Text>
          {incomingInvites.map((inv) => (
            <View key={inv.id} style={styles.memberRow}>
              <Text style={{ fontSize: 13, color: theme.text }}>
                Role: {inv.role}
              </Text>
              <PrimaryButton
                label="Accept Invite"
                loading={busy === "accept"}
                onPress={() => handleAcceptInvite(inv.token)}
              />
            </View>
          ))}
        </Card>
      ) : null}

      {isFamilyAdmin ? (
        <Card style={{ gap: 10 }}>
          <Text style={[styles.title, { color: theme.text }]}>
            Family Members & Invites
          </Text>
          <InputField
            label="Invite member email"
            value={inviteEmail}
            onChangeText={setInviteEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="family@example.com"
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["member", "admin", "viewer"] as const).map((r) => (
              <Pressable
                key={r}
                onPress={() => setInviteRole(r)}
                style={[
                  styles.pill,
                  {
                    backgroundColor:
                      inviteRole === r ? theme.primary : theme.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    textTransform: "capitalize",
                    color: inviteRole === r ? theme.primaryText : theme.text,
                  }}
                >
                  {r}
                </Text>
              </Pressable>
            ))}
          </View>
          <PrimaryButton
            label="Send Invitation"
            loading={busy === "invite"}
            onPress={handleInviteMember}
          />

          {members.map((m) => (
            <View key={m.id} style={styles.memberRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: theme.text }}>
                  {m.full_name || m.email}
                </Text>
                <Text style={{ fontSize: 11, color: theme.textMuted }}>
                  {m.email} · {m.role}
                </Text>
              </View>
              {m.user_id !== user?.id && m.role !== "owner" ? (
                <Pressable onPress={() => handleRemoveMember(m)}>
                  <Text style={{ fontSize: 12, color: theme.expense }}>
                    Remove
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      <PrimaryButton
        label="Sign Out"
        variant="danger"
        icon="log-out-outline"
        onPress={signOut}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { fontSize: 15, fontWeight: "700" },
  pill: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  wsItem: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
});
