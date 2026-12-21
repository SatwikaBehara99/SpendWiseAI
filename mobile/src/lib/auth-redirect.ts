export const ANDROID_AUTH_CALLBACK_URL = "spendwise://auth/callback";
export const ANDROID_RESET_CALLBACK_URL =
  "spendwise://auth/callback?type=recovery";

export interface ParsedAuthDeepLink {
  code?: string;
  tokenHash?: string;
  type?: string;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
  errorDescription?: string;
}

export function parseAuthDeepLink(url: string): ParsedAuthDeepLink {
  const result: ParsedAuthDeepLink = {};
  if (!url) return result;

  const [withoutHash, hash] = url.split("#");
  const queryIndex = withoutHash.indexOf("?");
  const params = new URLSearchParams(
    queryIndex !== -1 ? withoutHash.slice(queryIndex + 1) : ""
  );

  if (hash) {
    new URLSearchParams(hash).forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }

  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const error = params.get("error");
  const errorDescription = params.get("error_description");

  if (code) result.code = code;
  if (tokenHash) result.tokenHash = tokenHash;
  if (type) result.type = type;
  if (accessToken) result.accessToken = accessToken;
  if (refreshToken) result.refreshToken = refreshToken;
  if (error) result.error = error;
  if (errorDescription) result.errorDescription = errorDescription;

  return result;
}
