import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { createClient as createServerCookieClient } from "@/lib/supabase/server";
import { getAuthenticatedWorkspaceContext } from "@/lib/auth/workspace";
import { isUserEmailVerified } from "@/lib/auth/routes";
import { uuidSchema } from "@/lib/validations/transaction";
import type { Database } from "@/types/database";
import type { ActiveWorkspace } from "@/types/finance";

export interface ApiAuthContext {
  supabase: ReturnType<typeof createSupabaseJsClient<Database>>;
  userId: string;
  activeWorkspace: ActiveWorkspace;
}

/**
 * Authenticates API routes from either Web SSR cookies or Expo/mobile Bearer JWT.
 * Resolves workspace membership strictly through RLS.
 */
export async function resolveApiAuthContext(
  request: NextRequest,
  requestedWorkspaceId?: string | null
): Promise<ApiAuthContext | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (bearerToken) {
    const tokenClient = createSupabaseJsClient<Database>(
      supabaseUrl,
      supabaseAnonKey,
      {
        global: {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        },
      }
    );

    const {
      data: { user },
      error,
    } = await tokenClient.auth.getUser(bearerToken);

    if (error || !user || !isUserEmailVerified(user)) {
      return null;
    }

    const { data: memberships } = await tokenClient
      .from("workspace_members")
      .select(
        "role, workspace:workspaces(id, name, type, currency, created_by, created_at, updated_at)"
      )
      .eq("user_id", user.id);

    const workspaces: ActiveWorkspace[] = [];
    for (const m of memberships ?? []) {
      const ws = m.workspace;
      if (ws && !Array.isArray(ws)) {
        workspaces.push({ ...ws, role: m.role });
      }
    }

    const parsedWsId =
      requestedWorkspaceId && uuidSchema.safeParse(requestedWorkspaceId).success
        ? requestedWorkspaceId
        : null;
    const activeWorkspace =
      (parsedWsId ? workspaces.find((w) => w.id === parsedWsId) : undefined) ??
      workspaces.find((w) => w.type === "personal") ??
      workspaces[0];

    if (!activeWorkspace) {
      return null;
    }

    return {
      supabase: tokenClient,
      userId: user.id,
      activeWorkspace,
    };
  }

  const webContext = await getAuthenticatedWorkspaceContext();
  if (!webContext?.activeWorkspace) {
    return null;
  }

  const parsedWsId =
    requestedWorkspaceId && uuidSchema.safeParse(requestedWorkspaceId).success
      ? requestedWorkspaceId
      : null;
  const activeWorkspace =
    (parsedWsId
      ? webContext.workspaces.find((w) => w.id === parsedWsId)
      : undefined) ?? webContext.activeWorkspace;

  const cookieClient = await createServerCookieClient();
  return {
    supabase: cookieClient as unknown as ReturnType<
      typeof createSupabaseJsClient<Database>
    >,
    userId: webContext.user.id,
    activeWorkspace,
  };
}
