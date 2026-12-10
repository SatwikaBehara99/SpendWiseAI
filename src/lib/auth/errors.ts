export function mapAuthErrorMessage(rawMessage: string | undefined): string {
  if (!rawMessage) {
    return "Authentication failed. Please try again.";
  }

  const normalized = rawMessage.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "Incorrect email or password. Please check your credentials and try again.";
  }

  if (normalized.includes("email not confirmed")) {
    return "Please confirm your email address using the verification link sent to your inbox before signing in.";
  }

  if (
    normalized.includes("user already registered") ||
    normalized.includes("already been registered")
  ) {
    return "An account with this email already exists. Try signing in instead.";
  }

  if (normalized.includes("password should be at least")) {
    return "Password does not meet the minimum security requirements.";
  }

  if (normalized.includes("rate limit") || normalized.includes("too many requests")) {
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
