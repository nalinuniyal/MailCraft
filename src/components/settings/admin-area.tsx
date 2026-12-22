"use client";
import * as React from "react";
import { Activity, Eye, EyeOff, History, KeyRound, Loader2, Search, ShieldCheck, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { loadUserLog } from "@/lib/actions/admin";
import { dedupeLog, detailText, isSignInEvent, logLabel, type LogRow } from "@/lib/admin/log";

export type AdminUser = {
  id: string; email: string; first_name: string | null; last_name: string | null; display_name: string | null;
  created_at: string; last_sign_in_at: string | null; confirmed: boolean; is_admin: boolean;
  emails: number; ai_requests_30d: number; last_active_at: string | null;
};

const PANELS = [
  { id: "users", label: "Users", icon: Users },
  { id: "activity", label: "Activity log", icon: History },
  { id: "usage", label: "AI usage", icon: Activity },
  { id: "keys", label: "Server keys", icon: KeyRound },
] as const;
type PanelId = (typeof PANELS)[number]["id"];
const STORE = "sendable.adminHidden";

const when = (iso: string | null) => {
  if (!iso) return "Never";
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  if (mins < 60 * 24 * 7) return `${Math.round(mins / 1440)} d ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
const fullTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "");
const nameOf = (u: AdminUser) => [u.first_name, u.last_name].filter(Boolean).join(" ") || u.display_name || u.email.split("@")[0];

/**
 * Admin-only area on Settings: users, activity log, AI usage and server keys.
 * Each panel can be hidden; the choice is remembered on this device.
 */
export function AdminArea({ users, log, usage, keys }: { users: AdminUser[] | null; log: LogRow[]; usage: React.ReactNode; keys: React.ReactNode }) {
  const [hidden, setHidden] = React.useState<PanelId[]>([]);
  const [focusUser, setFocusUser] = React.useState<AdminUser | null>(null);
  React.useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- per-device preference from localStorage
      setHidden(JSON.parse(localStorage.getItem(STORE) ?? "[]"));
    } catch { /* ignore */ }
  }, []);
  const toggle = (id: PanelId) => setHidden((h) => {
    const next = h.includes(id) ? h.filter((x) => x !== id) : [...h, id];
    localStorage.setItem(STORE, JSON.stringify(next));
    return next;
  });
  const allHidden = hidden.length === PANELS.length;
  const setAll = (hide: boolean) => { const next = hide ? PANELS.map((p) => p.id) : []; localStorage.setItem(STORE, JSON.stringify(next)); setHidden(next); };
  const show = (id: PanelId) => !hidden.includes(id);

  return (
    <div className="space-y-5" data-testid="admin-area">
      <div className="bg-card flex flex-wrap items-center gap-2 rounded-xl border p-3">
        <span className="flex items-center gap-1.5 pr-1 text-sm font-semibold"><ShieldCheck className="text-primary size-4" /> Admin</span>
        <span className="text-muted-foreground mr-auto text-xs">Only admins see this.</span>
        {PANELS.map((p) => (
          <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={show(p.id)} data-testid={`admin-toggle-${p.id}`}
            className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors", show(p.id) ? "border-primary/40 bg-primary/10 text-foreground" : "text-muted-foreground")}>
            {show(p.id) ? <Eye className="size-3" /> : <EyeOff className="size-3" />} {p.label}
          </button>
        ))}
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setAll(!allHidden)}>{allHidden ? "Show all" : "Hide all"}</Button>
      </div>
      {show("users") && <UsersCard users={users} onPick={(u) => { setFocusUser(u); if (hidden.includes("activity")) toggle("activity"); requestAnimationFrame(() => document.getElementById("admin-activity")?.scrollIntoView({ behavior: "smooth", block: "start" })); }} />}
      {show("activity") && <ActivityCard initial={log} user={focusUser} onClearUser={() => setFocusUser(null)} />}
      {show("usage") && usage}
      {show("keys") && keys}
    </div>
  );
}

function UsersCard({ users, onPick }: { users: AdminUser[] | null; onPick: (u: AdminUser) => void }) {
  const [q, setQ] = React.useState("");
  const [now] = React.useState(() => Date.now());
  if (!users) return <Missing title="Users" />;
  const term = q.trim().toLowerCase();
  const list = term ? users.filter((u) => `${u.email} ${nameOf(u)}`.toLowerCase().includes(term)) : users;
  const weekAgo = now - 7 * 86400000;
  const activeWeek = users.filter((u) => u.last_active_at && Date.parse(u.last_active_at) > weekAgo).length;
  const newWeek = users.filter((u) => Date.parse(u.created_at) > weekAgo).length;
  return (
    <section id="admin-users" className="bg-card scroll-mt-20 space-y-4 rounded-xl border p-6" data-testid="admin-users">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><Users className="text-primary size-4" /> Users</h2>
          <p className="text-muted-foreground text-sm">Everyone with an account. Pick someone to see their activity.</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="h-8 pl-8 text-sm" aria-label="Search users" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Accounts" value={users.length} />
        <Stat label="Active this week" value={activeWeek} />
        <Stat label="New this week" value={newWeek} />
      </div>
      <div className="max-h-[420px] overflow-auto rounded-lg border scrollbar-thin">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-muted/60 text-muted-foreground sticky top-0 text-xs backdrop-blur">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Person</th>
              <th className="px-3 py-2 text-left font-medium">Joined</th>
              <th className="px-3 py-2 text-left font-medium">Last sign-in</th>
              <th className="px-3 py-2 text-left font-medium">Last active</th>
              <th className="px-3 py-2 text-right font-medium">Emails</th>
              <th className="px-3 py-2 text-right font-medium">AI (30 d)</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id} className="hover:bg-muted/50 cursor-pointer border-t transition-colors" onClick={() => onPick(u)} data-testid="admin-user-row">
                <td className="px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold">{nameOf(u).slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-medium">{nameOf(u)}{u.is_admin && <span className="bg-primary/15 text-primary rounded px-1 text-[10px] font-semibold">ADMIN</span>}{!u.confirmed && <span className="rounded bg-amber-500/15 px-1 text-[10px] font-semibold text-amber-700">UNCONFIRMED</span>}</p>
                      <p className="text-muted-foreground truncate text-xs">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 whitespace-nowrap" title={fullTime(u.created_at)}>{when(u.created_at)}</td>
                <td className="px-3 py-2 whitespace-nowrap" title={fullTime(u.last_sign_in_at)}>{when(u.last_sign_in_at)}</td>
                <td className="px-3 py-2 whitespace-nowrap" title={fullTime(u.last_active_at)}>{when(u.last_active_at)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{Number(u.emails)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{Number(u.ai_requests_30d)}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={6} className="text-muted-foreground px-3 py-6 text-center">No one matches “{q}”.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const FILTERS = [{ id: "all", label: "Everything" }, { id: "auth", label: "Sign-ins" }, { id: "app", label: "In the app" }] as const;

function ActivityCard({ initial, user, onClearUser }: { initial: LogRow[]; user: AdminUser | null; onClearUser: () => void }) {
  const [rows, setRows] = React.useState(initial);
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number]["id"]>("all");
  const [limit, setLimit] = React.useState(200);
  const [pending, start] = React.useTransition();
  const load = React.useCallback((uid: string | null, n: number) => start(async () => {
    const r = await loadUserLog(uid, n);
    if (!r.ok) return void toast.error(r.error);
    setRows(r.data);
  }), []);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    load(user?.id ?? null, limit);
  }, [user, limit, load]);
  const shown = dedupeLog(rows).filter((r) => filter === "all" || (filter === "auth" ? isSignInEvent(r) || r.source === "account" : r.source === "app" && !r.action.startsWith("auth.")));
  return (
    <section id="admin-activity" className="bg-card scroll-mt-20 space-y-4 rounded-xl border p-6" data-testid="admin-activity">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><History className="text-primary size-4" /> Activity log</h2>
          <p className="text-muted-foreground text-sm">Sign-ups, sign-ins and what people do in Sendable, newest first. Device and rough location come from the browser and your host; IP addresses aren&apos;t stored.</p>
        </div>
        <div className="bg-muted inline-flex rounded-lg p-0.5" role="group" aria-label="Filter">
          {FILTERS.map((f) => <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={cn("rounded-md px-2.5 py-1 text-xs font-medium", filter === f.id ? "bg-background shadow-sm" : "text-muted-foreground")}>{f.label}</button>)}
        </div>
      </div>
      {user && (
        <div className="bg-primary/10 flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm">
          Showing <strong className="truncate">{nameOf(user)}</strong> <span className="text-muted-foreground truncate text-xs">{user.email}</span>
          <button type="button" className="hover:bg-background ml-auto rounded p-0.5" aria-label="Show everyone" onClick={onClearUser}><X className="size-3.5" /></button>
        </div>
      )}
      <ol className={cn("max-h-[460px] space-y-0 overflow-auto rounded-lg border scrollbar-thin", pending && "opacity-60")}>
        {shown.map((r, i) => (
          <li key={`${r.at}-${i}`} className="flex items-start gap-3 border-b px-3 py-2 text-sm last:border-0">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", isSignInEvent(r) ? "bg-emerald-500" : r.source === "account" ? "bg-amber-500" : "bg-primary")} />
            <div className="min-w-0 flex-1">
              <p className="truncate"><span className="font-medium">{logLabel(r)}</span>{!user && <span className="text-muted-foreground"> · {r.email || "unknown"}</span>}</p>
              {detailText(r) && <p className="text-muted-foreground truncate text-xs">{detailText(r)}</p>}
            </div>
            <time className="text-muted-foreground shrink-0 text-xs whitespace-nowrap" dateTime={r.at} title={fullTime(r.at)}>{when(r.at)}</time>
          </li>
        ))}
        {!shown.length && <li className="text-muted-foreground px-3 py-6 text-center text-sm">Nothing here yet.</li>}
      </ol>
      {rows.length >= limit && limit < 1000 && (
        <Button variant="outline" size="sm" onClick={() => setLimit((n) => Math.min(n + 300, 1000))} disabled={pending}>{pending && <Loader2 className="animate-spin" />} Load more</Button>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value.toLocaleString()}</p>
    </div>
  );
}

function Missing({ title }: { title: string }) {
  return <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">{title}: run <code>supabase/upgrade.sql</code> in the Supabase SQL Editor to turn this on.</p>;
}
