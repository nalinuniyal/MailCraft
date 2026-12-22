import { ACTIVITY_LABELS } from "@/lib/activity";

export type LogRow = { at: string; user_id: string | null; email: string; source: string; action: string; details: unknown };

const ACCOUNT_LABELS: Record<string, string> = {
  login: "Signed in",
  logout: "Signed out",
  user_signedup: "Created account",
  user_confirmation_requested: "Confirmation email sent",
  user_recovery_requested: "Asked for a password reset",
  user_updated_password: "Changed password",
  user_modified: "Updated account",
  user_deleted: "Account deleted",
  user_invited: "Invited",
  user_reauthenticate_requested: "Asked to re-confirm identity",
};

export function logLabel(r: LogRow): string {
  if (r.source === "account") return ACCOUNT_LABELS[r.action] ?? r.action.replace(/_/g, " ");
  return ACTIVITY_LABELS[r.action] ?? r.action;
}

export const isSignInEvent = (r: LogRow) => (r.source === "account" && (r.action === "login" || r.action === "user_signedup")) || r.action === "auth.signed_in" || r.action === "auth.signed_up";

/**
 * The app records its own sign-in (with device and place) right after the auth
 * service records one, so drop the auth service's copy when both exist.
 */
export function dedupeLog(rows: LogRow[]): LogRow[] {
  const app = rows.filter((r) => r.action === "auth.signed_in" || r.action === "auth.signed_up");
  return rows.filter((r) => {
    if (r.source !== "account" || (r.action !== "login" && r.action !== "user_signedup")) return true;
    const t = Date.parse(r.at);
    const twin = r.action === "login" ? "auth.signed_in" : "auth.signed_up";
    return !app.some((a) => a.user_id === r.user_id && a.action === twin && Math.abs(Date.parse(a.at) - t) < 15_000);
  });
}

export function detailText(r: LogRow): string {
  const d = (r.details && typeof r.details === "object" ? r.details : {}) as Record<string, unknown>;
  const parts = [d.device, d.location, typeof d.name === "string" ? `“${d.name}”` : null, d.recipients ? `${d.recipients} recipient${d.recipients === 1 ? "" : "s"}` : null]
    .filter((x): x is string => typeof x === "string" && !!x);
  return parts.join(" · ");
}
