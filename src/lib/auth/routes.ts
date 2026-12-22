export const PROTECTED_ROUTE_PREFIXES = [
  "/dashboard",
  "/transactions",
  "/categories",
  "/budgets",
  "/bills",
  "/analytics",
  "/insights",
  "/settings",
] as const;

export const AUTH_ROUTES = ["/login", "/signup", "/forgot-password"] as const;

export const SESSION_BYPASS_PREFIXES = ["/auth/callback", "/api/health"] as const;

export const EMAIL_VERIFICATION_REQUIRED_MESSAGE =
  "Please confirm your email address using the verification link sent to your inbox before signing in.";

export function isUserEmailVerified(
  user: { email_confirmed_at?: string | null } | null | undefined
): boolean {
  return Boolean(user?.email_confirmed_at);
}

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isAuthPath(pathname: string): boolean {
  return AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

export function isSessionBypassPath(pathname: string): boolean {
  return SESSION_BYPASS_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function hasSupabaseAuthCookie(
  cookies: ReadonlyArray<{ name: string }>
): boolean {
  return cookies.some(
    (cookie) =>
      cookie.name.startsWith("sb-") &&
      cookie.name.includes("-auth-token") &&
      !cookie.name.includes("code-verifier")
  );
}

/**
 * Prevents open-redirect vulnerabilities by allowing only internal relative paths.
 */
export function sanitizeRedirectPath(
  rawPath: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!rawPath) {
    return fallback;
  }

  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }

  if (trimmed.includes("://") || /[\r\n]/.test(trimmed)) {
    return fallback;
  }

  return trimmed;
}
