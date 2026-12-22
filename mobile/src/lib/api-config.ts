const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "10.0.2.2"]);

function isDefaultDevRuntime(): boolean {
  const globalDev = (globalThis as { __DEV__?: boolean }).__DEV__;
  if (typeof globalDev === "boolean") {
    return globalDev;
  }
  return process.env.NODE_ENV !== "production";
}

export function isWebApiConfigured(
  rawUrl = process.env.EXPO_PUBLIC_API_URL,
  allowInsecureDev = isDefaultDevRuntime()
): boolean {
  const trimmed = rawUrl?.trim() ?? "";
  if (!trimmed || trimmed.includes("your-vercel-domain")) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol === "https:") {
    return allowInsecureDev || !LOCAL_DEV_HOSTS.has(parsed.hostname.toLowerCase());
  }

  if (parsed.protocol === "http:" && allowInsecureDev) {
    return true;
  }

  return false;
}

export function getApiBaseUrl(
  rawUrl = process.env.EXPO_PUBLIC_API_URL,
  allowInsecureDev = isDefaultDevRuntime()
): string | null {
  if (!isWebApiConfigured(rawUrl, allowInsecureDev)) {
    return null;
  }
  return (rawUrl as string).trim().replace(/\/+$/, "");
}
