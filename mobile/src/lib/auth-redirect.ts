export const ANDROID_AUTH_CALLBACK_URL = "spendwise://auth/callback";
export const ANDROID_RESET_CALLBACK_URL =
  "spendwise://auth/callback?type=recovery";

export interface ParsedAuthDeepLink {
  code?: string;
  tokenHash?: string;
  type?: string;
  error?: string;
  errorDescription?: string;
}

export function isValidAuthCallbackUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "spendwise:") {
      return false;
    }
    const normalized = `${parsed.host}${parsed.pathname}`.replace(/^\/+|\/+$/g, "");
    return normalized === "auth/callback";
  } catch {
    return false;
  }
}

export function parseAuthDeepLink(url: string): ParsedAuthDeepLink {
  const result: ParsedAuthDeepLink = {};
  if (!isValidAuthCallbackUrl(url)) {
    return result;
  }

  const [withoutHash, hash] = url.split("#");
  const queryIndex = withoutHash.indexOf("?");
  const params = new URLSearchParams(
    queryIndex !== -1 ? withoutHash.slice(queryIndex + 1) : ""
  );

  const hashParams = hash ? new URLSearchParams(hash) : null;
  if (
    params.has("access_token") ||
    params.has("refresh_token") ||
    hashParams?.has("access_token") ||
    hashParams?.has("refresh_token")
  ) {
    return {
      error: "unsupported_implicit_flow",
      errorDescription:
        "Legacy URL token fragments are disabled. Request a fresh verification link and open it directly.",
    };
  }

  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const error = params.get("error");
  const errorDescription = params.get("error_description");

  if (code) result.code = code;
  if (tokenHash) result.tokenHash = tokenHash;
  if (type) result.type = type;
  if (error) result.error = error;
  if (errorDescription) result.errorDescription = errorDescription;

  return result;
}
