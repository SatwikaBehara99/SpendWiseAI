import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  hasSupabaseAuthCookie,
  isAuthPath,
  isProtectedPath,
  isSessionBypassPath,
  isUserEmailVerified,
  sanitizeRedirectPath,
} from "@/lib/auth/routes";
import type { Database } from "@/types/database";

function redirectWithCookies(url: URL, sourceResponse: NextResponse): NextResponse {
  const redirectResponse = NextResponse.redirect(url);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie.name, cookie.value, cookie);
  });
  return redirectResponse;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { pathname, search } = request.nextUrl;

  if (isSessionBypassPath(pathname)) {
    return supabaseResponse;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  // Fast-path when no Supabase session cookie exists: avoid unnecessary auth network round-trips.
  if (!hasSupabaseAuthCookie(request.cookies.getAll())) {
    if (isProtectedPath(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      loginUrl.searchParams.set("next", sanitizeRedirectPath(`${pathname}${search}`));
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  // Router prefetches already carry a session cookie and are re-verified inside
  // Server Components (`getAuthenticatedWorkspaceContext`); avoid fanning out
  // duplicate remote `getUser()` HTTPS requests on sidebar link hover/viewport.
  const isRouterPrefetch =
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch" ||
    request.headers.get("sec-purpose") === "prefetch";
  if (isRouterPrefetch) {
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const verifiedUser = user && isUserEmailVerified(user) ? user : null;

  if (!verifiedUser && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const requestedPath = `${pathname}${search}`;
    loginUrl.searchParams.set("next", sanitizeRedirectPath(requestedPath));
    return redirectWithCookies(loginUrl, supabaseResponse);
  }

  if (verifiedUser && isAuthPath(pathname)) {
    const nextParam = request.nextUrl.searchParams.get("next");
    const destination = sanitizeRedirectPath(nextParam, "/dashboard");
    const redirectUrl = new URL(destination, request.url);
    return redirectWithCookies(redirectUrl, supabaseResponse);
  }

  return supabaseResponse;
}
