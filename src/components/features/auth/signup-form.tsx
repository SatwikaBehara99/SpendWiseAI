"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MailCheck,
  UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { signUpSchema } from "@/lib/validations/auth";
import {
  extractRateLimitCooldownSeconds,
  mapAuthErrorMessage,
} from "@/lib/auth/errors";
import {
  EMAIL_VERIFICATION_REQUIRED_MESSAGE,
  isUserEmailVerified,
} from "@/lib/auth/routes";
import { Button, buttonVariants } from "@/components/ui/button";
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

interface FieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export function SignUpForm() {
  const router = useRouter();

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [confirmationEmail, setConfirmationEmail] = React.useState<string | null>(
    null
  );
  const [resendNotice, setResendNotice] = React.useState<string | null>(null);
  const [isResending, setIsResending] = React.useState(false);
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const [successRedirecting, setSuccessRedirecting] = React.useState(false);
  const submitLockRef = React.useRef(false);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    setFormError(null);
    setFieldErrors({});

    const parsed = signUpSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        fullName: flattened.fullName?.[0],
        email: flattened.email?.[0],
        password: flattened.password?.[0],
        confirmPassword: flattened.confirmPassword?.[0],
      });
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const supabase = createClient();
      const origin = window.location.origin;

      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
          },
          emailRedirectTo: `${origin}/auth/callback`,
        },
      });

      if (error) {
        setFormError(mapAuthErrorMessage(error.message, error.code));
        return;
      }

      if (data.session) {
        if (!isUserEmailVerified(data.user)) {
          await supabase.auth.signOut();
          setConfirmationEmail(parsed.data.email);
          setFormError(EMAIL_VERIFICATION_REQUIRED_MESSAGE);
          return;
        }
        setSuccessRedirecting(true);
        router.push("/dashboard");
        router.refresh();
        return;
      }

      // Supabase obfuscates duplicate emails when confirmation is enabled by returning empty identities
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        setFormError(
          "An account with this email already exists. Please sign in or reset your password."
        );
        return;
      }

      setConfirmationEmail(parsed.data.email);
      setResendCooldown(60);
    } catch {
      setFormError(
        "Unable to complete registration right now. Please try again."
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleResend() {
    if (!confirmationEmail || isResending || resendCooldown > 0) return;
    setResendNotice(null);
    setFormError(null);
    setIsResending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: confirmationEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setFormError(mapAuthErrorMessage(error.message, error.code));
        const cooldown = extractRateLimitCooldownSeconds(
          error.message,
          error.code
        );
        if (cooldown) {
          setResendCooldown(cooldown);
        }
      } else {
        setResendNotice("Verification email resent. Please check your inbox.");
        setResendCooldown(60);
      }
    } catch {
      setFormError("Unable to resend verification email right now.");
    } finally {
      setIsResending(false);
    }
  }

  if (confirmationEmail) {
    return (
      <Card className="w-full max-w-md border-border/80 shadow-lg">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <MailCheck className="size-6" />
          </div>
          <CardTitle className="text-2xl font-semibold tracking-tight">
            Account created!
          </CardTitle>
          <CardDescription>
            Account created! Please verify your email to continue. Confirmation link sent to{" "}
            <span className="font-medium text-foreground">{confirmationEmail}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-center text-sm text-muted-foreground">
          <p>
            Click the confirmation link in the same browser to activate your account and initialize your Personal Finance workspace.
          </p>
          {resendNotice && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {resendNotice}
            </p>
          )}
          {formError && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
              {formError}
            </p>
          )}
          <div className="space-y-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isResending || resendCooldown > 0}
              onClick={handleResend}
              className="h-10 w-full cursor-pointer"
            >
              {isResending
                ? "Sending..."
                : resendCooldown > 0
                  ? `Resend available in ${resendCooldown}s`
                  : "Resend verification email"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmationEmail(null);
                setResendNotice(null);
                setFormError(null);
                setResendCooldown(0);
              }}
              className="h-10 w-full cursor-pointer"
            >
              Change email address
            </Button>
            <Link
              href="/login"
              className={buttonVariants({
                variant: "ghost",
                className: "h-10 w-full",
              })}
            >
              Back to sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md border-border/80 shadow-lg">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-2xl font-semibold tracking-tight">
          Create your account
        </CardTitle>
        <CardDescription>
          Get started with your personal finance workspace in seconds.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {successRedirecting && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>Account created! Opening your personal workspace...</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="signup-name">Full name</Label>
            <Input
              id="signup-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Alex Morgan"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              aria-invalid={Boolean(fieldErrors.fullName)}
              aria-describedby={
                fieldErrors.fullName ? "signup-name-error" : undefined
              }
              disabled={isSubmitting || successRedirecting}
              className="h-10"
              required
            />
            {fieldErrors.fullName && (
              <p id="signup-name-error" className="text-xs text-destructive">
                {fieldErrors.fullName}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-email">Email address</Label>
            <Input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={
                fieldErrors.email ? "signup-email-error" : undefined
              }
              disabled={isSubmitting || successRedirecting}
              className="h-10"
              required
            />
            {fieldErrors.email && (
              <p id="signup-email-error" className="text-xs text-destructive">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-password">Password</Label>
            <PasswordInput
              id="signup-password"
              name="password"
              autoComplete="new-password"
              placeholder="Min. 8 chars, upper, lower & number"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password
                  ? "signup-password-error"
                  : "signup-password-hint"
              }
              disabled={isSubmitting || successRedirecting}
              required
            />
            {fieldErrors.password ? (
              <p id="signup-password-error" className="text-xs text-destructive">
                {fieldErrors.password}
              </p>
            ) : (
              <p
                id="signup-password-hint"
                className="text-xs text-muted-foreground"
              >
                Use at least 8 characters including uppercase, lowercase, and a number.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-confirm-password">Confirm password</Label>
            <PasswordInput
              id="signup-confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword
                  ? "signup-confirm-error"
                  : undefined
              }
              disabled={isSubmitting || successRedirecting}
              required
            />
            {fieldErrors.confirmPassword && (
              <p id="signup-confirm-error" className="text-xs text-destructive">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isSubmitting || successRedirecting}
            className="h-10 w-full cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Creating account...
              </>
            ) : (
              <>
                <UserPlus className="size-4" />
                Create account
              </>
            )}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center text-sm text-muted-foreground">
        <span>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-emerald-600 underline-offset-4 hover:underline dark:text-emerald-400"
          >
            Sign in
          </Link>
        </span>
      </CardFooter>
    </Card>
  );
}
