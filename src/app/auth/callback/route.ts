import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { sanitizeRedirectPath } from "@/lib/auth/routes";
import { resolveSafeCallbackOrigin } from "@/lib/auth/callback-origin";
import type { Database } from "@/types/database";

function getCallbackErrorCode(error: { code?: string; message?: string }): string {
  const code = error.code?.toLowerCase() ?? "";
  const message = error.message?.toLowerCase() ?? "";

  if (code === "otp_expired" || message.includes("expired")) {
    return "link_expired";
  }

  return "auth_callback_failed";
}

export async function GET(request: NextRequest) {
  const { searchParams, origin: rawOrigin } = new URL(request.url);
  const origin = resolveSafeCallbackOrigin({
    rawForwardedHost: request.headers.get("x-forwarded-host"),
    rawForwardedProto: request.headers.get("x-forwarded-proto"),
    fallbackOrigin: rawOrigin,
  });
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const queryError = searchParams.get("error");
  const queryErrorCode = searchParams.get("error_code");
  const queryErrorDescription = searchParams.get("error_description");

  const defaultNext = type === "recovery" ? "/reset-password" : "/dashboard";
  const next = sanitizeRedirectPath(searchParams.get("next"), defaultNext);

  if (queryError || queryErrorCode || queryErrorDescription) {
    const mapped = getCallbackErrorCode({
      code: queryErrorCode ?? queryError ?? undefined,
      message: queryErrorDescription ?? undefined,
    });
    return NextResponse.redirect(`${origin}/login?error=${mapped}`);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
  }

  const successRedirect = NextResponse.redirect(`${origin}${next}`);

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) =>
          successRedirect.cookies.set(name, value, options)
        );
      },
    },
  });

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return successRedirect;
    }
    return NextResponse.redirect(
      `${origin}/login?error=${getCallbackErrorCode(error)}`
    );
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error) {
      return successRedirect;
    }
    return NextResponse.redirect(
      `${origin}/login?error=${getCallbackErrorCode(error)}`
    );
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
