import Link from "next/link";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { signUp } from "@/lib/actions/auth";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <div className="grid gap-6">
      <div className="auth-rise">
        <p className="text-primary text-sm font-semibold">Free to start</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">Create your account</h1>
        <p className="text-muted-foreground mt-2 text-sm">Your emails, templates and test data stay private to you.</p>
      </div>
      <AuthForm
        action={signUp}
        submitLabel="Create account"
        fields={[
          { name: "displayName", label: "Name", autoComplete: "name", placeholder: "Ada Lovelace", required: false },
          { name: "email", label: "Email", type: "email", autoComplete: "email", placeholder: "you@company.com" },
          { name: "password", label: "Password", type: "password", autoComplete: "new-password", placeholder: "At least 8 characters" },
        ]}
      />
      <p className="auth-rise text-muted-foreground text-sm" style={{ animationDelay: "360ms" }}>
        Already have an account? <Link href="/login" className="text-primary font-medium underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
