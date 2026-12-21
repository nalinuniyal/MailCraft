"use client";
import * as React from "react";
import Link from "next/link";
import { AuthForm } from "./auth-form";
import { signIn } from "@/lib/actions/auth";
import { forgetLastUser, readLastUser, writeLastUser, type LastUser } from "@/lib/remember";

function timeGreeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/**
 * Sign-in with a greeting that fits: a returning person on this browser is
 * welcomed back by name with their email filled in; anyone else gets a
 * first-time welcome.
 */
export function LoginPanel({ next, linkError }: { next: string; linkError: boolean }) {
  const [ready, setReady] = React.useState(false);
  const [last, setLast] = React.useState<LastUser | null>(null);
  const [greeting, setGreeting] = React.useState("Hello");
  React.useEffect(() => {
    // Browser-only values, read after hydration so server and client HTML match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLast(readLastUser());
    setGreeting(timeGreeting());
    setReady(true);
  }, []);

  return (
    <div className="grid gap-7">
      <div className="auth-rise min-h-[84px]">
        {ready && last ? (
          <>
            <div className="flex items-center gap-3">
              <span className="bg-primary/12 text-primary flex size-11 items-center justify-center rounded-full text-sm font-semibold ring-4 ring-primary/5">{last.initials || "?"}</span>
              <div className="min-w-0">
                <p className="text-muted-foreground text-sm">{greeting}</p>
                <h1 className="text-2xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere] md:text-3xl" data-testid="auth-greeting">Welcome back{last.firstName ? `, ${last.firstName}` : ""}</h1>
              </div>
            </div>
            <p className="text-muted-foreground mt-3 text-sm">
              Not {last.firstName || last.email}?{" "}
              <button type="button" className="text-foreground font-medium underline-offset-4 hover:underline" onClick={() => { forgetLastUser(); setLast(null); }}>Use another account</button>
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl" data-testid="auth-greeting">{ready ? "Sign in to Sendable" : "\u00a0"}</h1>
            <p className="text-muted-foreground mt-2 text-sm">Build, test and send emails your whole team can trust.</p>
          </>
        )}
      </div>
      {linkError && <p className="text-destructive text-sm">That link is invalid or has expired. Please try again.</p>}
      <AuthForm
        key={last?.email ?? "new"}
        action={signIn}
        hidden={{ next }}
        submitLabel={last ? "Continue" : "Sign in"}
        onSubmit={(fd) => { const email = String(fd.get("email") ?? ""); if (email && email !== last?.email) writeLastUser({ email, firstName: "", initials: email[0]?.toUpperCase() ?? "" }); }}
        fields={[
          { name: "email", label: "Email", type: "email", autoComplete: "email", placeholder: "you@company.com", defaultValue: last?.email },
          { name: "password", label: "Password", type: "password", autoComplete: "current-password", autoFocus: !!last },
        ]}
      />
      <div className="auth-rise text-muted-foreground flex justify-between text-sm" style={{ animationDelay: "320ms" }}>
        <Link href="/forgot-password" className="hover:text-foreground underline-offset-4 transition-colors hover:underline">Forgot password?</Link>
        <span>New here? <Link href="/signup" className="text-primary font-medium underline-offset-4 hover:underline">Create an account</Link></span>
      </div>
    </div>
  );
}
