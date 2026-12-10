"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MailPlus,
  Plus,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
} from "lucide-react";
import {
  acceptInvitationAction,
  createFamilyWorkspaceAction,
  deleteFamilyWorkspaceAction,
  inviteFamilyMemberAction,
  removeMemberAction,
  revokeInvitationAction,
  switchWorkspaceAction,
  updateMemberRoleAction,
  updateProfileAction,
  updateWorkspaceAction,
} from "@/lib/finance/workspace-actions";
import type { WorkspaceSettingsData } from "@/lib/finance/settings";
import { CURRENCY_OPTIONS } from "@/lib/validations/workspace";
import { formatShortDate, resolveWorkspaceCurrency } from "@/lib/utils";
import type { ProfileRow, WorkspaceRole } from "@/types/database";
import type { ActiveWorkspace } from "@/types/finance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SettingsWorkspaceProps {
  userId: string;
  userEmail: string;
  profile: ProfileRow | null;
  workspaces: ActiveWorkspace[];
  activeWorkspace: ActiveWorkspace | null;
  settingsData: WorkspaceSettingsData;
  initialInviteToken?: string;
}

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-background px-2.5 py-1 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:[color-scheme:dark] [&_option]:bg-popover [&_option]:text-popover-foreground";

export function SettingsWorkspace({
  userId,
  userEmail,
  profile,
  workspaces,
  activeWorkspace,
  settingsData,
  initialInviteToken = "",
}: SettingsWorkspaceProps) {
  const router = useRouter();
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const [fullName, setFullName] = React.useState(profile?.full_name ?? "");
  const [defaultCurrency, setDefaultCurrency] = React.useState(
    resolveWorkspaceCurrency(profile?.default_currency)
  );

  const [familyName, setFamilyName] = React.useState("");
  const [familyCurrency, setFamilyCurrency] = React.useState(
    resolveWorkspaceCurrency(profile?.default_currency)
  );

  const [wsName, setWsName] = React.useState(activeWorkspace?.name ?? "");
  const [wsCurrency, setWsCurrency] = React.useState(
    resolveWorkspaceCurrency(activeWorkspace?.currency, profile?.default_currency)
  );

  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<"admin" | "member" | "viewer">(
    "member"
  );
  const [latestInviteToken, setLatestInviteToken] = React.useState<string | null>(
    null
  );
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);
  const [manualInviteToken, setManualInviteToken] = React.useState(
    initialInviteToken
  );

  function notifySuccess(msg: string) {
    setErrorMessage(null);
    setStatusMessage(msg);
    router.refresh();
  }

  function notifyError(msg: string) {
    setStatusMessage(null);
    setErrorMessage(msg);
  }

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("profile");
    const res = await updateProfileAction({ fullName, defaultCurrency });
    setBusyAction(null);
    if (res.success) notifySuccess(res.message ?? "Profile saved.");
    else notifyError(res.message ?? "Could not save profile.");
  }

  async function handleCreateFamily(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("create-family");
    const res = await createFamilyWorkspaceAction({
      name: familyName,
      currency: familyCurrency,
    });
    setBusyAction(null);
    if (res.success) {
      setFamilyName("");
      notifySuccess(res.message ?? "Family workspace created.");
    } else {
      notifyError(res.message ?? "Could not create workspace.");
    }
  }

  async function handleSwitchWorkspace(id: string) {
    setBusyAction(`switch-${id}`);
    const res = await switchWorkspaceAction(id);
    setBusyAction(null);
    if (res.success) notifySuccess(res.message ?? "Workspace switched.");
    else notifyError(res.message ?? "Could not switch workspace.");
  }

  async function handleUpdateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("update-ws");
    const res = await updateWorkspaceAction({
      name: wsName,
      currency: wsCurrency,
    });
    setBusyAction(null);
    if (res.success) notifySuccess(res.message ?? "Workspace updated.");
    else notifyError(res.message ?? "Could not update workspace.");
  }

  async function handleDeleteFamilyWorkspace() {
    setBusyAction("delete-ws");
    const res = await deleteFamilyWorkspaceAction();
    setBusyAction(null);
    if (res.success) notifySuccess(res.message ?? "Workspace deleted.");
    else notifyError(res.message ?? "Could not delete workspace.");
  }

  async function handleInviteMember(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("invite");
    const res = await inviteFamilyMemberAction({
      email: inviteEmail,
      role: inviteRole,
    });
    setBusyAction(null);
    if (res.success) {
      setInviteEmail("");
      setLatestInviteToken(res.token ?? null);
      notifySuccess(res.message ?? "Invitation created.");
    } else {
      notifyError(res.message ?? "Could not send invitation.");
    }
  }

  async function handleAcceptInvite(token: string) {
    setBusyAction(`accept-${token}`);
    const res = await acceptInvitationAction(token);
    setBusyAction(null);
    if (res.success) {
      setManualInviteToken("");
      notifySuccess(res.message ?? "Joined workspace.");
    } else {
      notifyError(res.message ?? "Could not accept invitation.");
    }
  }

  async function handleRevokeInvite(id: string) {
    setBusyAction(`revoke-${id}`);
    const res = await revokeInvitationAction(id);
    setBusyAction(null);
    if (res.success) notifySuccess(res.message ?? "Invitation revoked.");
    else notifyError(res.message ?? "Could not revoke invitation.");
  }

  async function handleRoleChange(memberId: string, role: WorkspaceRole) {
    setBusyAction(`role-${memberId}`);
    const res = await updateMemberRoleAction(memberId, role);
    setBusyAction(null);
    if (res.success) notifySuccess(res.message ?? "Role updated.");
    else notifyError(res.message ?? "Could not update role.");
  }

  async function handleRemoveMember(memberId: string) {
    setBusyAction(`remove-${memberId}`);
    const res = await removeMemberAction(memberId);
    setBusyAction(null);
    if (res.success) notifySuccess(res.message ?? "Member removed.");
    else notifyError(res.message ?? "Could not remove member.");
  }

  async function handleCopyInviteLink(token: string) {
    const link = `${window.location.origin}/settings?invite=${token}`;
    await navigator.clipboard.writeText(link);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  }

  const isFamily = activeWorkspace?.type === "family";
  const isOwner = activeWorkspace?.role === "owner";
  const isAdminOrOwner =
    activeWorkspace?.role === "owner" || activeWorkspace?.role === "admin";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Family &amp; Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile, switch between personal and family workspaces, and invite household members.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {(errorMessage || settingsData.error) && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage ?? settingsData.error}</span>
        </div>
      )}

      {(settingsData.incomingInvitations.length > 0 || manualInviteToken) && (
        <Card className="border-emerald-500/40 bg-emerald-500/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MailPlus className="size-4 text-emerald-600 dark:text-emerald-400" />
              Pending Family Invitations for You
            </CardTitle>
            <CardDescription>
              Accept an invitation below to join a shared family workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {settingsData.incomingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {inv.workspace?.name ?? "Family Workspace"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Role: <span className="capitalize">{inv.role}</span> · Expires{" "}
                    {formatShortDate(inv.expires_at)}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyAction === `accept-${inv.token}`}
                  onClick={() => handleAcceptInvite(inv.token)}
                  className="cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
                >
                  {busyAction === `accept-${inv.token}`
                    ? "Joining..."
                    : "Accept invitation"}
                </Button>
              </div>
            ))}

            {manualInviteToken && (
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3 sm:flex-row sm:items-center">
                <Input
                  value={manualInviteToken}
                  onChange={(e) => setManualInviteToken(e.target.value)}
                  placeholder="Paste invite token UUID"
                  className="h-9 flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={busyAction === `accept-${manualInviteToken}`}
                  onClick={() => handleAcceptInvite(manualInviteToken)}
                  className="cursor-pointer"
                >
                  Join with token
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              Your Profile
            </CardTitle>
            <CardDescription>
              Signed in as <span className="font-medium">{userEmail}</span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full name</Label>
                <Input
                  id="profile-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-currency">Default currency</Label>
                <select
                  id="profile-currency"
                  value={defaultCurrency}
                  onChange={(e) => setDefaultCurrency(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="submit"
                disabled={busyAction === "profile"}
                className="cursor-pointer gap-2"
              >
                {busyAction === "profile" && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                Save profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="size-4 text-emerald-600 dark:text-emerald-400" />
              Create Family Workspace
            </CardTitle>
            <CardDescription>
              Start a shared household space to manage joint budgets, bills, and expenses.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateFamily} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="family-name">Workspace name</Label>
                <Input
                  id="family-name"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="e.g., Morgan Household"
                  className="h-10"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="family-currency">Currency</Label>
                <select
                  id="family-currency"
                  value={familyCurrency}
                  onChange={(e) => setFamilyCurrency(e.target.value)}
                  className={SELECT_CLASS}
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="submit"
                disabled={busyAction === "create-family"}
                className="cursor-pointer gap-2 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
              >
                {busyAction === "create-family" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                Create family workspace
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="size-4 text-emerald-600 dark:text-emerald-400" />
            Your Workspaces ({workspaces.length})
          </CardTitle>
          <CardDescription>
            Select which personal or family workspace is active across your dashboard, transactions, and budgets.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspace?.id;
            return (
              <div
                key={ws.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                  isActive
                    ? "border-emerald-500/60 bg-emerald-500/8"
                    : "border-border/80 bg-card"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-medium text-foreground">
                      {ws.name}
                    </p>
                    <Badge variant="outline" className="capitalize text-[10px]">
                      {ws.type}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Role: <span className="capitalize">{ws.role}</span> ·{" "}
                    {ws.currency}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={isActive ? "secondary" : "outline"}
                  disabled={isActive || busyAction === `switch-${ws.id}`}
                  onClick={() => handleSwitchWorkspace(ws.id)}
                  className="w-full cursor-pointer"
                >
                  {isActive
                    ? "Active workspace"
                    : busyAction === `switch-${ws.id}`
                      ? "Switching..."
                      : "Switch to workspace"}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {activeWorkspace && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="size-4 text-emerald-600 dark:text-emerald-400" />
              Active Workspace: {activeWorkspace.name}
            </CardTitle>
            <CardDescription>
              {isFamily
                ? "Manage family members, roles, and invitations protected by PostgreSQL RLS."
                : "Personal workspaces are private to your account. Create or switch to a Family workspace to collaborate."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {isAdminOrOwner && (
              <form
                onSubmit={handleUpdateWorkspace}
                className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-4 sm:grid-cols-12 sm:items-end"
              >
                <div className="space-y-1.5 sm:col-span-5">
                  <Label htmlFor="ws-rename">Workspace name</Label>
                  <Input
                    id="ws-rename"
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    className="h-10"
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-3">
                  <Label htmlFor="ws-currency">Currency</Label>
                  <select
                    id="ws-currency"
                    value={wsCurrency}
                    onChange={(e) => setWsCurrency(e.target.value)}
                    className={SELECT_CLASS}
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2 sm:col-span-4">
                  <Button
                    type="submit"
                    disabled={busyAction === "update-ws"}
                    className="cursor-pointer flex-1"
                  >
                    Save changes
                  </Button>
                  {isFamily && isOwner && (
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={busyAction === "delete-ws"}
                      onClick={handleDeleteFamilyWorkspace}
                      aria-label="Delete family workspace"
                      className="cursor-pointer"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </form>
            )}

            {isFamily && isAdminOrOwner && (
              <div className="space-y-3 rounded-xl border border-border/70 p-4">
                <p className="text-sm font-medium text-foreground">
                  Invite a family member
                </p>
                <form
                  onSubmit={handleInviteMember}
                  className="grid gap-3 sm:grid-cols-12 sm:items-end"
                >
                  <div className="space-y-1.5 sm:col-span-6">
                    <Label htmlFor="invite-email">Member email</Label>
                    <Input
                      id="invite-email"
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="partner@example.com"
                      className="h-10"
                      required
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-3">
                    <Label htmlFor="invite-role">Role</Label>
                    <select
                      id="invite-role"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(
                          e.target.value as "admin" | "member" | "viewer"
                        )
                      }
                      className={SELECT_CLASS}
                    >
                      <option value="member">Member (read/write)</option>
                      <option value="admin">Admin (manage all)</option>
                      <option value="viewer">Viewer (read-only)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <Button
                      type="submit"
                      disabled={busyAction === "invite"}
                      className="h-10 w-full cursor-pointer gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
                    >
                      <MailPlus className="size-4" />
                      Send invite
                    </Button>
                  </div>
                </form>

                {latestInviteToken && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 p-2.5 text-xs">
                    <span className="text-muted-foreground">
                      Share invite link with your family member:
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => handleCopyInviteLink(latestInviteToken)}
                      className="cursor-pointer gap-1"
                    >
                      {copiedToken === latestInviteToken ? (
                        <Check className="size-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      {copiedToken === latestInviteToken
                        ? "Copied link"
                        : "Copy invite link"}
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">
                Members ({settingsData.members.length})
              </p>
              <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                {settingsData.members.map((member) => {
                  const isSelf = member.user_id === userId;
                  const memberName =
                    member.profile?.full_name ||
                    member.profile?.email ||
                    "Member";
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {memberName} {isSelf ? "(You)" : ""}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {member.profile?.email ?? ""} · Joined{" "}
                          {formatShortDate(member.joined_at)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {isFamily && isOwner && !isSelf ? (
                          <select
                            aria-label={`Role for ${memberName}`}
                            value={member.role}
                            disabled={busyAction === `role-${member.id}`}
                            onChange={(e) =>
                              handleRoleChange(
                                member.id,
                                e.target.value as WorkspaceRole
                              )
                            }
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs capitalize"
                          >
                            <option value="owner">Owner</option>
                            <option value="admin">Admin</option>
                            <option value="member">Member</option>
                            <option value="viewer">Viewer</option>
                          </select>
                        ) : (
                          <Badge variant="outline" className="capitalize">
                            {member.role}
                          </Badge>
                        )}

                        {isFamily &&
                          member.role !== "owner" &&
                          (isAdminOrOwner || isSelf) && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              disabled={busyAction === `remove-${member.id}`}
                              onClick={() => handleRemoveMember(member.id)}
                              aria-label={
                                isSelf ? "Leave workspace" : `Remove ${memberName}`
                              }
                              className="cursor-pointer text-muted-foreground hover:text-destructive"
                            >
                              <UserMinus className="size-4" />
                            </Button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {isFamily && settingsData.sentInvitations.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">
                  Pending Sent Invitations ({settingsData.sentInvitations.length})
                </p>
                <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                  {settingsData.sentInvitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {inv.email}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Role: <span className="capitalize">{inv.role}</span> ·
                          Expires {formatShortDate(inv.expires_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => handleCopyInviteLink(inv.token)}
                          className="cursor-pointer gap-1"
                        >
                          {copiedToken === inv.token ? (
                            <Check className="size-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                          Copy link
                        </Button>
                        {isAdminOrOwner && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={busyAction === `revoke-${inv.id}`}
                            onClick={() => handleRevokeInvite(inv.id)}
                            className="cursor-pointer text-destructive hover:text-destructive"
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
