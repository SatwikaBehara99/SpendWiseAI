export const ACTIVE_WORKSPACE_COOKIE = "spendwise_workspace_id";

export function getActiveWorkspaceCookieOptions(
  isProduction = process.env.NODE_ENV === "production"
) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
}
