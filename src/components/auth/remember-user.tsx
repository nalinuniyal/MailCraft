"use client";
import * as React from "react";
import { writeLastUser } from "@/lib/remember";
import { initialsFor } from "@/lib/initials";

/** Remembers the signed-in person's first name on this browser for the next sign-in greeting. */
export function RememberUser({ email, firstName, name, lastName }: { email: string | null; firstName?: string | null; lastName?: string | null; name?: string | null }) {
  React.useEffect(() => {
    if (!email) return;
    const first = firstName?.trim() || name?.trim().split(/\s+/)[0] || "";
    writeLastUser({ email, firstName: first, initials: initialsFor({ firstName, lastName, name, email }) });
  }, [email, firstName, lastName, name]);
  return null;
}
