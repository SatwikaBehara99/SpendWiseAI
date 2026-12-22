"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, LogIn, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { loginSchema } from "@/lib/validations/auth";
import {
  extractRateLimitCooldownSeconds,
  mapAuthErrorMessage,
} from "@/lib/auth/errors";
import {
  EMAIL_VERIFICATION_REQUIRED_MESSAGE,
  isUserEmailVerified,
  sanitizeRedirectPath,
} from "@/lib/auth/routes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/features/auth/password-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<{
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = React.useState(false);
  const [resendStatus, setResendStatus] = React.useState<string | null>(null);
  const [isResending, setIsResending] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "/dashboard");
  const signedOut = searchParams.get("signedOut") === "1";
  const passwordReset = searchParams.get("reset") === "1";
  const errorParam = searchParams.get("error");
  const callbackExpired = errorParam === "link_expired";
  const callbackError = errorParam === "auth_callback_failed";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setResendStatus(null);
    setNeedsConfirmation(false);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        const lowerMsg = error.message.toLowerCase();
        if (
          lowerMsg.includes("email not confirmed") ||
          error.code === "email_not_confirmed"
        ) {
          setNeedsConfirmation(true);
        }
        setFormError(mapAuthErrorMessage(error.message, error.code));
        return;
      }

      if (data.session && !isUserEmailVerified(data.user)) {
        await supabase.auth.signOut();
        setNeedsConfirmation(true);
        setFormError(EMAIL_VERIFICATION_REQUIRED_MESSAGE);
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setFormError(
        "Unable to connect to authentication service. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendConfirmation() {
    setResendStatus(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setFieldErrors((prev) => ({
        ...prev,
        email: "Enter your email address above to resend the confirmation link.",
      }));
      return;
    }

    setIsResending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: trimmedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setFormError(mapAuthErrorMessage(error.message, error.code));
        void extractRateLimitCooldownSeconds(error.message, error.code);
      } else {
        setResendStatus(
          `Confirmation link sent to ${trimmedEmail}. Open it in this same browser.`
        );
      }
    } catch {
      setFormError("Could not resend verification email. Please try again.");
    } finally {
      setIsResending(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-border/80 shadow-lg">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-2xl font-semibold tracking-tight">
          Welcome back
        </CardTitle>
        <CardDescription>
          Sign in to your SpendWise AI account to manage personal and family finances.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {signedOut && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>You have been signed out safely.</span>
          </div>
        )}

        {passwordReset && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>Password updated. Sign in with your new password.</span>
          </div>
        )}

        {resendStatus && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{resendStatus}</span>
          </div>
        )}

        {callbackExpired && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                Your verification link has expired. Enter your email below to resend a fresh confirmation link.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={isResending}
              onClick={handleResendConfirmation}
              className="cursor-pointer gap-1.5"
            >
              <Mail className="size-3.5" />
              {isResending ? "Sending..." : "Resend confirmation email"}
            </Button>
          </div>
        )}

        {callbackError && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                Verification link could not be completed—it may have already been used or opened in a different browser. Try signing in below or resend a link.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={isResending}
              onClick={handleResendConfirmation}
              className="cursor-pointer gap-1.5"
            >
              <Mail className="size-3.5" />
              {isResending ? "Sending..." : "Resend confirmation email"}
            </Button>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{formError}</span>
            </div>
            {needsConfirmation && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={isResending}
                onClick={handleResendConfirmation}
                className="cursor-pointer gap-1.5"
              >
                <Mail className="size-3.5" />
                {isResending ? "Sending..." : "Resend confirmation email"}
              </Button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email address</Label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
              disabled={isSubmitting}
              className="h-10"
              required
            />
            {fieldErrors.email && (
              <p id="login-email-error" className="text-xs text-destructive">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">Password</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-emerald-600 underline-offset-4 hover:underline dark:text-emerald-400"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? "login-password-error" : undefined
              }
              disabled={isSubmitting}
              required
            />
            {fieldErrors.password && (
              <p id="login-password-error" className="text-xs text-destructive">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-10 w-full cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <LogIn className="size-4" />
                Sign in
              </>
            )}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center text-sm text-muted-foreground">
        <span>
          New to SpendWise AI?{" "}
          <Link
            href="/signup"
            className="font-medium text-emerald-600 underline-offset-4 hover:underline dark:text-emerald-400"
          >
            Create an account
          </Link>
        </span>
      </CardFooter>
    </Card>
  );
}
