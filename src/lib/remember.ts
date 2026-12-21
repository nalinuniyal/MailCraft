/** Who signed in last on this browser, so the sign-in page can greet them by name. Holds no secrets. */
export const LAST_USER_KEY = "sendable.lastUser";

export type LastUser = { firstName: string; email: string; initials: string };

export function readLastUser(): LastUser | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_USER_KEY) ?? "null");
    return v && typeof v.email === "string" ? { firstName: String(v.firstName ?? ""), email: v.email, initials: String(v.initials ?? "") } : null;
  } catch {
    return null;
  }
}

export function writeLastUser(u: LastUser) {
  try { localStorage.setItem(LAST_USER_KEY, JSON.stringify(u)); } catch { /* private mode */ }
}

export function forgetLastUser() {
  try { localStorage.removeItem(LAST_USER_KEY); } catch { /* ignore */ }
}
