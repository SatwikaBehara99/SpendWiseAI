export function extractRateLimitCooldownSeconds(
  rawMessage: string | undefined,
  errorCode?: string | null
): number | null {
  if (!rawMessage && !errorCode) {
    return null;
  }

  const normalized = (rawMessage ?? "").toLowerCase();
  const afterMatch = normalized.match(/after\s+(\d+)\s+second/);
  if (afterMatch) {
    const parsed = Number(afterMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.max(1, Math.round(parsed));
    }
  }

  if (
    errorCode === "over_email_send_rate_limit" ||
    normalized.includes("email rate limit")
  ) {
    return null;
  }

  if (
    errorCode === "over_request_rate_limit" ||
    normalized.includes("rate limit") ||
    normalized.includes("too many requests")
  ) {
    return 60;
  }

  return null;
}

export function mapAuthErrorMessage(
  rawMessage: string | undefined,
  errorCode?: string | null
): string {
  if (!rawMessage && !errorCode) {
    return "Authentication failed. Please try again.";
  }

  const normalized = (rawMessage ?? "").toLowerCase();
  const code = (errorCode ?? "").toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "Incorrect email or password. Please check your credentials and try again.";
  }

  if (
    normalized.includes("email not confirmed") ||
    code === "email_not_confirmed"
  ) {
    return "Please confirm your email address using the verification link sent to your inbox before signing in.";
  }

  if (
    normalized.includes("user already registered") ||
    normalized.includes("already been registered") ||
    code === "user_already_exists"
  ) {
    return "An account with this email already exists. Try signing in instead.";
  }

  if (
    normalized.includes("password should be at least") ||
    code === "weak_password"
  ) {
    return "Password does not meet the minimum security requirements.";
  }

  const afterMatch = normalized.match(/after\s+(\d+)\s+second/);
  if (afterMatch) {
    const seconds = Math.max(1, Number(afterMatch[1]));
    return `Please wait ${seconds} seconds before requesting another verification email.`;
  }

  if (
    code === "over_email_send_rate_limit" ||
    normalized.includes("email rate limit")
  ) {
    return "Verification email limit reached on the server. Please wait up to an hour before requesting another email, or try signing in if your account is already verified.";
  }

  if (
    code === "over_request_rate_limit" ||
    normalized.includes("rate limit") ||
    normalized.includes("too many requests")
  ) {
    return "Too many attempts. Please wait a minute before trying again.";
  }

  if (normalized.includes("invalid email")) {
    return "Please enter a valid email address.";
  }

  if (normalized.includes("signup is disabled")) {
    return "New account registration is currently disabled.";
  }

  return "Something went wrong during authentication. Please try again.";
}
