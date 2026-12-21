import React from "react";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import type { Session, User } from "@supabase/supabase-js";
import type { EmailOtpType } from "@supabase/supabase-js";
import type { ProfileRow } from "@shared/types/database";
import type { ActiveWorkspace } from "@shared/types/finance";
import { resolveWorkspaceCurrency } from "@/lib/currency";
import { parseAuthDeepLink } from "@/lib/auth-redirect";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

const ACTIVE_WORKSPACE_KEY = "spendwise_mobile_workspace_id";

interface AuthContextValue {
  configured: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  workspaces: ActiveWorkspace[];
  activeWorkspace: ActiveWorkspace | null;
  currency: string;
  recoveryRedirect: boolean;
  isProcessingCallback: boolean;
  authCallbackError: string | null;
  clearRecoveryRedirect: () => void;
  clearCallbackError: () => void;
  refreshWorkspaceContext: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [isLoading, setIsLoading] = React.useState(true);
  const [session, setSession] = React.useState<Session | null>(null);
  const [profile, setProfile] = React.useState<ProfileRow | null>(null);
  const [workspaces, setWorkspaces] = React.useState<ActiveWorkspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = React.useState<string | null>(
    null
  );
  const [recoveryRedirect, setRecoveryRedirect] = React.useState(false);
  const [isProcessingCallback, setIsProcessingCallback] = React.useState(false);
  const [authCallbackError, setAuthCallbackError] = React.useState<string | null>(
    null
  );

  const loadWorkspaceData = React.useCallback(
    async (nextSession: Session | null) => {
      if (!configured || !nextSession?.user) {
        setProfile(null);
        setWorkspaces([]);
        setActiveWorkspaceId(null);
        return;
      }

      const supabase = getSupabaseClient();
      const userId = nextSession.user.id;

      const [{ data: profileData }, { data: memberships }, savedWsId] =
        await Promise.all([
          supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
          supabase
            .from("workspace_members")
            .select(
              "role, workspace:workspaces(id, name, type, currency, created_by, created_at, updated_at)"
            )
            .eq("user_id", userId),
          SecureStore.getItemAsync(ACTIVE_WORKSPACE_KEY).catch(() => null),
        ]);

      const resolvedWorkspaces: ActiveWorkspace[] = [];
      for (const m of memberships ?? []) {
        const ws = m.workspace;
        if (ws && !Array.isArray(ws)) {
          resolvedWorkspaces.push({
            ...ws,
            role: m.role,
          });
        }
      }

      const chosen =
        (savedWsId
          ? resolvedWorkspaces.find((w) => w.id === savedWsId)
          : undefined) ??
        resolvedWorkspaces.find((w) => w.type === "personal") ??
        resolvedWorkspaces[0] ??
        null;

      setProfile((profileData as ProfileRow | null) ?? null);
      setWorkspaces(resolvedWorkspaces);
      setActiveWorkspaceId(chosen?.id ?? null);
    },
    [configured]
  );

  const handleDeepLinkUrl = React.useCallback(
    async (url: string) => {
      if (!configured || !url) return;
      const params = parseAuthDeepLink(url);

      if (params.error || params.errorDescription) {
        const rawErr = params.errorDescription || params.error || "";
        const isExpired = rawErr.toLowerCase().includes("expired");
        setAuthCallbackError(
          isExpired
            ? "Your verification link has expired. Request a fresh link below."
            : "Email verification failed. Please request a fresh confirmation link."
        );
        return;
      }

      if (!params.code && !params.tokenHash && !params.accessToken) {
        return;
      }

      setIsProcessingCallback(true);
      setAuthCallbackError(null);
      try {
        const supabase = getSupabaseClient();
        if (params.code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(
            params.code
          );
          if (error) {
            setAuthCallbackError(
              error.message.toLowerCase().includes("expired")
                ? "Your verification link has expired. Please resend confirmation."
                : "Could not complete verification. Try signing in or resending the link."
            );
            return;
          }
          if (data.session) {
            setSession(data.session);
            await loadWorkspaceData(data.session);
          }
          if (params.type === "recovery") {
            setRecoveryRedirect(true);
          }
          return;
        }

        if (params.tokenHash && params.type) {
          const { data, error } = await supabase.auth.verifyOtp({
            type: params.type as EmailOtpType,
            token_hash: params.tokenHash,
          });
          if (error) {
            setAuthCallbackError(
              error.message.toLowerCase().includes("expired")
                ? "Your verification link has expired. Please resend confirmation."
                : "Could not verify your email token. Please resend confirmation."
            );
            return;
          }
          if (data.session) {
            setSession(data.session);
            await loadWorkspaceData(data.session);
          }
          if (params.type === "recovery") {
            setRecoveryRedirect(true);
          }
          return;
        }

        if (params.accessToken && params.refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: params.accessToken,
            refresh_token: params.refreshToken,
          });
          if (error) {
            setAuthCallbackError("Unable to establish authenticated session.");
            return;
          }
          if (data.session) {
            setSession(data.session);
            await loadWorkspaceData(data.session);
          }
          if (params.type === "recovery") {
            setRecoveryRedirect(true);
          }
        }
      } catch {
        setAuthCallbackError("Network error while verifying your email.");
      } finally {
        setIsProcessingCallback(false);
      }
    },
    [configured, loadWorkspaceData]
  );

  React.useEffect(() => {
    if (!configured) {
      setIsLoading(false);
      return;
    }

    let mounted = true;
    const supabase = getSupabaseClient();

    (async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) {
          await handleDeepLinkUrl(initialUrl);
        }

        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession();

        if (!mounted) return;
        setSession(initialSession);
        await loadWorkspaceData(initialSession);
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
        void loadWorkspaceData(nextSession);
      }
    );

    const urlSubscription = Linking.addEventListener("url", (event) => {
      void handleDeepLinkUrl(event.url);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      urlSubscription.remove();
    };
  }, [configured, handleDeepLinkUrl, loadWorkspaceData]);

  const refreshWorkspaceContext = React.useCallback(async () => {
    await loadWorkspaceData(session);
  }, [loadWorkspaceData, session]);

  const switchWorkspace = React.useCallback(
    async (workspaceId: string) => {
      const target = workspaces.find((w) => w.id === workspaceId);
      if (!target) return;
      setActiveWorkspaceId(target.id);
      await SecureStore.setItemAsync(ACTIVE_WORKSPACE_KEY, target.id).catch(
        () => undefined
      );
    },
    [workspaces]
  );

  const signOut = React.useCallback(async () => {
    if (!configured) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    await SecureStore.deleteItemAsync(ACTIVE_WORKSPACE_KEY).catch(
      () => undefined
    );
    setSession(null);
    setProfile(null);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
  }, [configured]);

  const activeWorkspace = React.useMemo(() => {
    if (workspaces.length === 0) return null;
    return (
      workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null
    );
  }, [activeWorkspaceId, workspaces]);

  const currency = resolveWorkspaceCurrency(
    activeWorkspace?.currency,
    profile?.default_currency
  );

  const value = React.useMemo<AuthContextValue>(
    () => ({
      configured,
      isLoading,
      session,
      user: session?.user ?? null,
      profile,
      workspaces,
      activeWorkspace,
      currency,
      recoveryRedirect,
      isProcessingCallback,
      authCallbackError,
      clearRecoveryRedirect: () => setRecoveryRedirect(false),
      clearCallbackError: () => setAuthCallbackError(null),
      refreshWorkspaceContext,
      switchWorkspace,
      signOut,
    }),
    [
      configured,
      isLoading,
      session,
      profile,
      workspaces,
      activeWorkspace,
      currency,
      recoveryRedirect,
      isProcessingCallback,
      authCallbackError,
      refreshWorkspaceContext,
      switchWorkspace,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return ctx;
}
