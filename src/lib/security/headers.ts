export interface SecurityHeaderOptions {
  isDev?: boolean;
  supabaseUrl?: string;
}

export interface HttpHeaderEntry {
  key: string;
  value: string;
}

function extractOrigin(rawUrl?: string): { https: string | null; wss: string | null } {
  if (!rawUrl) {
    return { https: null, wss: null };
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { https: null, wss: null };
    }
    const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    return {
      https: parsed.origin,
      wss: `${wsProtocol}//${parsed.host}`,
    };
  } catch {
    return { https: null, wss: null };
  }
}

export function buildContentSecurityPolicy(
  options: SecurityHeaderOptions = {}
): string {
  const isDev =
    options.isDev ?? process.env.NODE_ENV === "development";
  const supabaseOrigins = extractOrigin(
    options.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  );

  const connectSources = new Set<string>([
    "'self'",
    "https://*.supabase.co",
    "wss://*.supabase.co",
  ]);
  const mediaSources = new Set<string>([
    "'self'",
    "https://*.supabase.co",
  ]);

  if (supabaseOrigins.https) {
    connectSources.add(supabaseOrigins.https);
    mediaSources.add(supabaseOrigins.https);
  }
  if (supabaseOrigins.wss) {
    connectSources.add(supabaseOrigins.wss);
  }

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${Array.from(mediaSources).join(" ")} blob: data:`,
    "font-src 'self' data:",
    `connect-src ${Array.from(connectSources).join(" ")}`,
    `frame-src ${Array.from(mediaSources).join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (!isDev) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

export function getSecurityHeaders(
  options: SecurityHeaderOptions = {}
): HttpHeaderEntry[] {
  return [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
    {
      key: "X-Frame-Options",
      value: "DENY",
    },
    {
      key: "X-Content-Type-Options",
      value: "nosniff",
    },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=()",
    },
    {
      key: "X-DNS-Prefetch-Control",
      value: "off",
    },
  ];
}
