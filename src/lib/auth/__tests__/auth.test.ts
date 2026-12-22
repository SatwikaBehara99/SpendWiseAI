import test from "node:test";
import assert from "node:assert/strict";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signUpSchema,
} from "../../validations/auth";
import {
  hasSupabaseAuthCookie,
  isAuthPath,
  isProtectedPath,
  isSessionBypassPath,
  isUserEmailVerified,
  sanitizeRedirectPath,
} from "../routes";
import {
  extractRateLimitCooldownSeconds,
  mapAuthErrorMessage,
} from "../errors";

test("loginSchema validates and normalizes email", () => {
  const result = loginSchema.safeParse({
    email: "  Alex.Morgan@Example.COM ",
    password: "Secret123",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.email, "alex.morgan@example.com");
  }
});

test("loginSchema rejects invalid email and empty password", () => {
  const result = loginSchema.safeParse({
    email: "not-an-email",
    password: "",
  });

  assert.equal(result.success, false);
  if (!result.success) {
    const errors = result.error.flatten().fieldErrors;
    assert.ok(errors.email?.[0]);
    assert.ok(errors.password?.[0]);
  }
});

test("signUpSchema enforces password complexity and confirmation match", () => {
  const weak = signUpSchema.safeParse({
    fullName: "Alex Morgan",
    email: "alex@example.com",
    password: "password",
    confirmPassword: "password",
  });
  assert.equal(weak.success, false);

  const mismatch = signUpSchema.safeParse({
    fullName: "Alex Morgan",
    email: "alex@example.com",
    password: "Password1",
    confirmPassword: "Password2",
  });
  assert.equal(mismatch.success, false);

  const valid = signUpSchema.safeParse({
    fullName: "  Alex Morgan  ",
    email: "Alex@Example.com",
    password: "Password1",
    confirmPassword: "Password1",
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.fullName, "Alex Morgan");
    assert.equal(valid.data.email, "alex@example.com");
  }
});

test("route protection helpers classify protected, auth, and public paths", () => {
  assert.equal(isProtectedPath("/dashboard"), true);
  assert.equal(isProtectedPath("/dashboard/overview"), true);
  assert.equal(isProtectedPath("/transactions"), true);
  assert.equal(isProtectedPath("/"), false);
  assert.equal(isProtectedPath("/login"), false);
  assert.equal(isProtectedPath("/auth/callback"), false);

  assert.equal(isAuthPath("/login"), true);
  assert.equal(isAuthPath("/signup"), true);
  assert.equal(isAuthPath("/forgot-password"), true);
  assert.equal(isAuthPath("/auth/callback"), false);
  assert.equal(isAuthPath("/dashboard"), false);

  assert.equal(isSessionBypassPath("/auth/callback"), true);
  assert.equal(isSessionBypassPath("/api/health"), true);
  assert.equal(isSessionBypassPath("/dashboard"), false);
});

test("hasSupabaseAuthCookie detects active auth token cookies without matching code-verifier", () => {
  assert.equal(hasSupabaseAuthCookie([]), false);
  assert.equal(
    hasSupabaseAuthCookie([{ name: "sb-reiroxakhvruziikdrcg-auth-token-code-verifier" }]),
    false
  );
  assert.equal(
    hasSupabaseAuthCookie([{ name: "sb-reiroxakhvruziikdrcg-auth-token" }]),
    true
  );
  assert.equal(
    hasSupabaseAuthCookie([{ name: "sb-reiroxakhvruziikdrcg-auth-token.0" }]),
    true
  );
});

test("sanitizeRedirectPath prevents open redirects", () => {
  assert.equal(sanitizeRedirectPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/transactions?month=2026-12"), "/transactions?month=2026-12");
  assert.equal(sanitizeRedirectPath("https://evil.com/phish"), "/dashboard");
  assert.equal(sanitizeRedirectPath("//evil.com"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/\\evil.com"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/dashboard\r\nSet-Cookie: bad=1"), "/dashboard");
  assert.equal(sanitizeRedirectPath(null), "/dashboard");
});

test("mapAuthErrorMessage maps Supabase errors to friendly copy", () => {
  assert.match(
    mapAuthErrorMessage("Invalid login credentials"),
    /Incorrect email or password/i
  );
  assert.match(
    mapAuthErrorMessage("Email not confirmed"),
    /confirm your email/i
  );
  assert.match(
    mapAuthErrorMessage("User already registered"),
    /already exists/i
  );
  assert.equal(
    mapAuthErrorMessage("Some internal database error XYZ"),
    "Something went wrong during authentication. Please try again."
  );
});

test("forgotPasswordSchema and resetPasswordSchema validate password recovery inputs", () => {
  const forgotOk = forgotPasswordSchema.safeParse({
    email: "  Alex@Example.COM ",
  });
  assert.equal(forgotOk.success, true);
  if (forgotOk.success) {
    assert.equal(forgotOk.data.email, "alex@example.com");
  }

  const resetBad = resetPasswordSchema.safeParse({
    password: "Password1",
    confirmPassword: "Password2",
  });
  assert.equal(resetBad.success, false);

  const resetOk = resetPasswordSchema.safeParse({
    password: "Password1",
    confirmPassword: "Password1",
  });
  assert.equal(resetOk.success, true);
});

test("rate-limit helpers distinguish email-send cap, exact cooldown seconds, and general limits", () => {
  assert.match(
    mapAuthErrorMessage(
      "Email rate limit exceeded",
      "over_email_send_rate_limit"
    ),
    /wait up to an hour/i
  );
  assert.equal(
    extractRateLimitCooldownSeconds(
      "Email rate limit exceeded",
      "over_email_send_rate_limit"
    ),
    null
  );

  assert.equal(
    mapAuthErrorMessage(
      "For security purposes, you can only request this after 45 seconds."
    ),
    "Please wait 45 seconds before requesting another verification email."
  );
  assert.equal(
    extractRateLimitCooldownSeconds(
      "For security purposes, you can only request this after 45 seconds."
    ),
    45
  );

  assert.match(
    mapAuthErrorMessage("Too many requests", "over_request_rate_limit"),
    /Too many attempts/i
  );
  assert.equal(
    extractRateLimitCooldownSeconds(
      "Too many requests",
      "over_request_rate_limit"
    ),
    60
  );
});

test("isUserEmailVerified requires email_confirmed_at to be populated", () => {
  assert.equal(isUserEmailVerified(null), false);
  assert.equal(isUserEmailVerified(undefined), false);
  assert.equal(isUserEmailVerified({ email_confirmed_at: null }), false);
  assert.equal(isUserEmailVerified({ email_confirmed_at: "" }), false);
  assert.equal(
    isUserEmailVerified({ email_confirmed_at: "2026-12-22T06:00:00Z" }),
    true
  );
});
