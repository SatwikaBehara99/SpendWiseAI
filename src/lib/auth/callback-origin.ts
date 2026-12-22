function extractHost(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const withProto = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
    return new URL(withProto).host.toLowerCase();
  } catch {
    return null;
  }
}

export function isValidHostnameHeader(host: string): boolean {
  return /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host);
}

export function resolveSafeCallbackOrigin(params: {
  rawForwardedHost?: string | null;
  rawForwardedProto?: string | null;
  fallbackOrigin: string;
  isDevelopment?: boolean;
  configuredAppUrl?: string | null;
  vercelHosts?: ReadonlyArray<string | null | undefined>;
}): string {
  const {
    rawForwardedHost,
    rawForwardedProto,
    fallbackOrigin,
    isDevelopment = process.env.NODE_ENV === "development",
    configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL,
    vercelHosts = [
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
      process.env.VERCEL_BRANCH_URL,
      process.env.VERCEL_URL,
    ],
  } = params;

  if (isDevelopment || !rawForwardedHost) {
    return fallbackOrigin;
  }

  const candidateHost = rawForwardedHost.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!candidateHost || !isValidHostnameHeader(candidateHost)) {
    return fallbackOrigin;
  }

  const allowedHosts = new Set<string>();
  const fallbackHost = extractHost(fallbackOrigin);
  if (fallbackHost) allowedHosts.add(fallbackHost);

  const configuredHost = extractHost(configuredAppUrl);
  if (configuredHost) allowedHosts.add(configuredHost);

  for (const vh of vercelHosts) {
    const h = extractHost(vh);
    if (h) allowedHosts.add(h);
  }

  if (!allowedHosts.has(candidateHost)) {
    return fallbackOrigin;
  }

  const proto = rawForwardedProto === "http" ? "http" : "https";
  return `${proto}://${candidateHost}`;
}
