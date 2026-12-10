import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { ProfileRow } from "@/types/database";
import type { ActiveWorkspace } from "@/types/finance";
import type { User } from "@supabase/supabase-js";

export const ACTIVE_WORKSPACE_COOKIE = "spendwise_workspace_id";

export interface AuthenticatedWorkspaceContext {
  user: User;
  profile: ProfileRow | null;
  workspaces: ActiveWorkspace[];
  activeWorkspace: ActiveWorkspace | null;
  systemCategoryCount: number;
}

/**
 * Resolves the authenticated Supabase user, profile, and RLS-authorized workspaces.
 * Active workspace selection reads the cookie only as a hint and validates it
 * strictly against the user's RLS-returned memberships.
 */
export const getAuthenticatedWorkspaceContext = cache(
  async (): Promise<AuthenticatedWorkspaceContext | null> => {
    await connection();
    const [supabase, cookieStore] = await Promise.all([
      createClient(),
      cookies(),
    ]);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return null;
    }

    const [{ data: profile }, { data: memberships }, { count: categoryCount }] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase
          .from("workspace_members")
          .select(
            "role, workspace:workspaces(id, name, type, currency, created_by, created_at, updated_at)"
          )
          .eq("user_id", user.id),
        supabase
          .from("categories")
          .select("id", { count: "exact", head: true })
          .eq("is_system", true),
      ]);

    const workspaces: ActiveWorkspace[] = [];
    for (const membership of memberships ?? []) {
      const ws = membership.workspace;
      if (ws && !Array.isArray(ws)) {
        workspaces.push({
          ...ws,
          role: membership.role,
        });
      }
    }

    const preferredId = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value;
    const activeWorkspace =
      (preferredId
        ? workspaces.find((ws) => ws.id === preferredId)
        : undefined) ??
      workspaces.find((ws) => ws.type === "personal") ??
      workspaces[0] ??
      null;

    return {
      user,
      profile: profile ?? null,
      workspaces,
      activeWorkspace,
      systemCategoryCount: categoryCount ?? 0,
    };
  }
);
