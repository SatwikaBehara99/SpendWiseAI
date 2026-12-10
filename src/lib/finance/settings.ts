import { createClient } from "@/lib/supabase/server";
import type { WorkspaceInvitationRow, WorkspaceRole } from "@/types/database";

export interface WorkspaceMemberDetail {
  id: string;
  user_id: string;
  role: WorkspaceRole;
  joined_at: string;
  profile: {
    id: string;
    email: string;
    full_name: string | null;
  } | null;
}

export interface IncomingInvitationDetail extends WorkspaceInvitationRow {
  workspace: {
    id: string;
    name: string;
  } | null;
}

export interface WorkspaceSettingsData {
  members: WorkspaceMemberDetail[];
  sentInvitations: WorkspaceInvitationRow[];
  incomingInvitations: IncomingInvitationDetail[];
  error: string | null;
}

export async function getWorkspaceSettingsData(
  workspaceId: string,
  userEmail: string,
  canViewSentInvites: boolean
): Promise<WorkspaceSettingsData> {
  const supabase = await createClient();

  const membersPromise = supabase
    .from("workspace_members")
    .select(
      "id, user_id, role, joined_at, profile:profiles(id, email, full_name)"
    )
    .eq("workspace_id", workspaceId)
    .order("joined_at", { ascending: true });

  const sentPromise = canViewSentInvites
    ? supabase
        .from("workspace_invitations")
        .select("*")
        .eq("workspace_id", workspaceId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
    : Promise.resolve({ data: [] as WorkspaceInvitationRow[], error: null });

  const incomingPromise = userEmail
    ? supabase
        .from("workspace_invitations")
        .select("*, workspace:workspaces(id, name)")
        .eq("status", "pending")
        .ilike("email", userEmail)
        .order("created_at", { ascending: false })
    : Promise.resolve({ data: [], error: null });

  const [membersRes, sentRes, incomingRes] = await Promise.all([
    membersPromise,
    sentPromise,
    incomingPromise,
  ]);

  if (membersRes.error) {
    return {
      members: [],
      sentInvitations: [],
      incomingInvitations: [],
      error: "Unable to load workspace members right now.",
    };
  }

  const members: WorkspaceMemberDetail[] = (membersRes.data ?? []).map((row) => {
    const prof = Array.isArray(row.profile)
      ? row.profile[0] ?? null
      : row.profile ?? null;
    return {
      id: row.id,
      user_id: row.user_id,
      role: row.role,
      joined_at: row.joined_at,
      profile: prof,
    };
  });

  const incomingInvitations: IncomingInvitationDetail[] = (
    incomingRes.data ?? []
  ).map((row) => {
    const ws = Array.isArray(row.workspace)
      ? row.workspace[0] ?? null
      : row.workspace ?? null;
    return {
      ...row,
      workspace: ws,
    } as IncomingInvitationDetail;
  });

  return {
    members,
    sentInvitations: (sentRes.data ?? []) as WorkspaceInvitationRow[],
    incomingInvitations,
    error: null,
  };
}
