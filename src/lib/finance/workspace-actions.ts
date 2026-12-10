"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  ACTIVE_WORKSPACE_COOKIE,
  getAuthenticatedWorkspaceContext,
} from "@/lib/auth/workspace";
import { uuidSchema } from "@/lib/validations/transaction";
import {
  createWorkspaceSchema,
  inviteMemberSchema,
  memberRoleUpdateSchema,
  profileUpdateSchema,
} from "@/lib/validations/workspace";

export interface ActionResult {
  success: boolean;
  message?: string;
  token?: string;
}

export async function switchWorkspaceAction(
  workspaceId: string
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(workspaceId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid workspace selection." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context) {
    return { success: false, message: "Authentication required." };
  }

  const target = context.workspaces.find((ws) => ws.id === idParsed.data);
  if (!target) {
    return {
      success: false,
      message: "You do not have access to this workspace.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_WORKSPACE_COOKIE, target.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  revalidatePath("/", "layout");
  return { success: true, message: `Switched to ${target.name}.` };
}

export async function updateProfileAction(input: {
  fullName: string;
  defaultCurrency: string;
}): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context) {
    return { success: false, message: "Authentication required." };
  }

  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review profile fields.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      default_currency: parsed.data.defaultCurrency,
    })
    .eq("id", context.user.id);

  if (error) {
    return { success: false, message: "Unable to update profile." };
  }

  revalidatePath("/", "layout");
  return { success: true, message: "Profile updated." };
}

export async function createFamilyWorkspaceAction(input: {
  name: string;
  currency: string;
}): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context) {
    return { success: false, message: "Authentication required." };
  }

  const parsed = createWorkspaceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please enter a valid workspace name.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .insert({
      name: parsed.data.name,
      type: "family",
      currency: parsed.data.currency,
      created_by: context.user.id,
    })
    .select("id, name")
    .single();

  if (error || !data) {
    return {
      success: false,
      message: "Unable to create family workspace right now.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_WORKSPACE_COOKIE, data.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  revalidatePath("/", "layout");
  return {
    success: true,
    message: `Family workspace "${data.name}" created and selected.`,
  };
}

export async function updateWorkspaceAction(input: {
  name: string;
  currency: string;
}): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "No active workspace." };
  }

  if (!["owner", "admin"].includes(context.activeWorkspace.role)) {
    return {
      success: false,
      message: "Only owners and admins can update workspace settings.",
    };
  }

  const parsed = createWorkspaceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Invalid workspace settings.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("workspaces")
    .update({
      name: parsed.data.name,
      currency: parsed.data.currency,
    })
    .eq("id", context.activeWorkspace.id);

  if (error) {
    return { success: false, message: "Unable to update workspace." };
  }

  revalidatePath("/", "layout");
  return { success: true, message: "Workspace settings updated." };
}

export async function deleteFamilyWorkspaceAction(): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "No active workspace." };
  }

  if (
    context.activeWorkspace.type !== "family" ||
    context.activeWorkspace.role !== "owner"
  ) {
    return {
      success: false,
      message: "Only the owner can delete a family workspace.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("workspaces")
    .delete()
    .eq("id", context.activeWorkspace.id);

  if (error) {
    return { success: false, message: "Unable to delete family workspace." };
  }

  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_WORKSPACE_COOKIE);

  revalidatePath("/", "layout");
  return {
    success: true,
    message: "Family workspace deleted. Switched back to Personal Finance.",
  };
}

export async function inviteFamilyMemberAction(input: {
  email: string;
  role: "admin" | "member" | "viewer";
}): Promise<ActionResult> {
  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "No active workspace." };
  }

  if (context.activeWorkspace.type !== "family") {
    return {
      success: false,
      message: "Members can only be invited to family workspaces.",
    };
  }

  if (!["owner", "admin"].includes(context.activeWorkspace.role)) {
    return {
      success: false,
      message: "Only owners and admins can invite family members.",
    };
  }

  const parsed = inviteMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please provide a valid email.",
    };
  }

  if (parsed.data.email === context.user.email?.toLowerCase()) {
    return {
      success: false,
      message: "You are already a member of this workspace.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_invitations")
    .insert({
      workspace_id: context.activeWorkspace.id,
      email: parsed.data.email,
      role: parsed.data.role,
      invited_by: context.user.id,
    })
    .select("token")
    .single();

  if (error || !data) {
    return {
      success: false,
      message: "Unable to create invitation right now.",
    };
  }

  revalidatePath("/settings");
  return {
    success: true,
    message: `Invitation created for ${parsed.data.email}. Share the invite link or have them sign in to accept.`,
    token: data.token,
  };
}

export async function revokeInvitationAction(
  invitationId: string
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(invitationId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid invitation." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "No active workspace." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("workspace_invitations")
    .update({ status: "revoked" })
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id);

  if (error) {
    return { success: false, message: "Unable to revoke invitation." };
  }

  revalidatePath("/settings");
  return { success: true, message: "Invitation revoked." };
}

export async function acceptInvitationAction(
  inviteToken: string
): Promise<ActionResult> {
  const tokenParsed = uuidSchema.safeParse(inviteToken);
  if (!tokenParsed.success) {
    return { success: false, message: "Invalid invitation token." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context) {
    return { success: false, message: "Authentication required." };
  }

  const supabase = await createClient();
  const { data: workspaceId, error } = await supabase.rpc(
    "accept_workspace_invitation",
    {
      invite_token: tokenParsed.data,
    }
  );

  if (error || !workspaceId) {
    return {
      success: false,
      message:
        error?.message ??
        "Invitation is invalid, expired, or addressed to a different email.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  revalidatePath("/", "layout");
  return {
    success: true,
    message: "Joined family workspace!",
  };
}

export async function updateMemberRoleAction(
  memberId: string,
  nextRole: string
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(memberId);
  const roleParsed = memberRoleUpdateSchema.safeParse({ role: nextRole });
  if (!idParsed.success || !roleParsed.success) {
    return { success: false, message: "Invalid member or role." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "No active workspace." };
  }

  if (context.activeWorkspace.role !== "owner") {
    return {
      success: false,
      message: "Only workspace owners can update member roles.",
    };
  }

  const supabase = await createClient();
  const { data: owners } = await supabase
    .from("workspace_members")
    .select("id, role")
    .eq("workspace_id", context.activeWorkspace.id)
    .eq("role", "owner");

  const isSoleOwnerDemotion =
    (owners?.length ?? 0) <= 1 &&
    owners?.[0]?.id === idParsed.data &&
    roleParsed.data.role !== "owner";

  if (isSoleOwnerDemotion) {
    return {
      success: false,
      message:
        "Assign another owner before changing the sole owner's role.",
    };
  }

  const { error } = await supabase
    .from("workspace_members")
    .update({ role: roleParsed.data.role })
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id);

  if (error) {
    return { success: false, message: "Unable to update member role." };
  }

  revalidatePath("/", "layout");
  return { success: true, message: "Member role updated." };
}

export async function removeMemberAction(
  memberId: string
): Promise<ActionResult> {
  const idParsed = uuidSchema.safeParse(memberId);
  if (!idParsed.success) {
    return { success: false, message: "Invalid member identifier." };
  }

  const context = await getAuthenticatedWorkspaceContext();
  if (!context?.activeWorkspace) {
    return { success: false, message: "No active workspace." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("workspace_members")
    .delete()
    .eq("id", idParsed.data)
    .eq("workspace_id", context.activeWorkspace.id);

  if (error) {
    return {
      success: false,
      message: "Unable to remove member. Owners cannot be removed directly.",
    };
  }

  revalidatePath("/", "layout");
  return { success: true, message: "Membership updated." };
}
