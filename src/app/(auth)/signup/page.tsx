import type { Metadata } from "next";
import { SignUpForm } from "@/components/features/auth/signup-form";

export const metadata: Metadata = {
  title: "Create Account — SpendWise AI",
};

export default function SignUpPage() {
  return <SignUpForm />;
}
