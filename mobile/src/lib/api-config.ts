export function isWebApiConfigured(
  rawUrl = process.env.EXPO_PUBLIC_API_URL
): boolean {
  const trimmed = rawUrl?.trim() ?? "";
  return (
    (trimmed.startsWith("https://") || trimmed.startsWith("http://")) &&
    !trimmed.includes("your-vercel-domain")
  );
}

export function getApiBaseUrl(
  rawUrl = process.env.EXPO_PUBLIC_API_URL
): string | null {
  if (!isWebApiConfigured(rawUrl)) {
    return null;
  }
  return (rawUrl as string).trim().replace(/\/+$/, "");
}
