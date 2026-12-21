"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { deleteSmtpSettings, saveSmtpSettings } from "@/lib/actions/smtp";

export interface SmtpSummary { host: string; port: number; username: string | null; from: string; hasPassword: boolean; lastVerifiedAt: string | null }

const PRESETS = [
  { id: "gmail", label: "Gmail / Google Workspace", host: "smtp.gmail.com", port: 587, hint: "Use your Google address as the username and a 16-letter app password from myaccount.google.com/apppasswords (needs 2-Step Verification)." },
  { id: "m365", label: "Microsoft 365 / Outlook", host: "smtp.office365.com", port: 587, hint: "Use your email address and password (or an app password). Your admin must allow Authenticated SMTP for the mailbox." },
  { id: "brevo", label: "Brevo (free)", host: "smtp-relay.brevo.com", port: 587, hint: "In Brevo: Settings › SMTP & API. Use the SMTP login and generate an SMTP key as the password. Verify the From address in Brevo first." },
  { id: "custom", label: "Other", host: "", port: 587, hint: "Any SMTP service works: Amazon SES, SendGrid, Mailgun, Postmark, Resend or your own server." },
] as const;

/** Lets each user connect their own mail server for test sends. The password is checked, then stored encrypted. */
export function SmtpForm({ current, serverConfigured, compact }: { current: SmtpSummary | null; serverConfigured: boolean; compact?: boolean }) {
  const router = useRouter();
  const initialPreset = current ? PRESETS.find((p) => p.host === current.host)?.id ?? "custom" : "gmail";
  const [preset, setPreset] = React.useState<string>(initialPreset);
  const [form, setForm] = React.useState({
    host: current?.host ?? "smtp.gmail.com", port: String(current?.port ?? 587), username: current?.username ?? "", password: "", from: current?.from ?? "", testTo: "",
  });
  const [busy, setBusy] = React.useState<null | "save" | "delete">(null);
  const [error, setError] = React.useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const p = PRESETS.find((x) => x.id === preset) ?? PRESETS[3];

  const pick = (id: string) => {
    setPreset(id);
    const np = PRESETS.find((x) => x.id === id)!;
    if (np.host) setForm((f) => ({ ...f, host: np.host, port: String(np.port) }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    setError(null);
    const r = await saveSmtpSettings({ host: form.host, port: Number(form.port), username: form.username || undefined, password: form.password || undefined, from: form.from || form.username, testTo: form.testTo || undefined });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    toast.success(r.data.sentTo ? `Connected. A confirmation email is on its way to ${r.data.sentTo}.` : "Connected to your mail server");
    setForm((f) => ({ ...f, password: "" }));
    router.refresh();
  };

  const remove = async () => {
    setBusy("delete");
    const r = await deleteSmtpSettings();
    setBusy(null);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Mail server removed");
    router.refresh();
  };

  return (
    <form onSubmit={save} className="space-y-4" data-testid="smtp-form">
      {current && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          <span className="flex min-w-0 items-center gap-2"><CheckCircle2 className="size-4 shrink-0 text-emerald-600" /><span className="truncate">Sending through <strong>{current.host}</strong> as {current.from}</span></span>
          <Button type="button" variant="ghost" size="sm" onClick={remove} disabled={busy !== null}>{busy === "delete" ? <Loader2 className="animate-spin" /> : <Trash2 />} Remove</Button>
        </div>
      )}
      {!current && serverConfigured && <p className="text-muted-foreground text-sm">Test sends currently use the server&apos;s mail settings. Add your own here to send from your address instead.</p>}
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mail provider">
        {PRESETS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={preset === x.id} onClick={() => pick(x.id)}
            className={cn("rounded-full border px-3 py-1.5 text-xs transition", preset === x.id ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted/60")}>{x.label}</button>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">{p.hint}</p>
      <div className={cn("grid gap-3", !compact && "sm:grid-cols-[1fr_120px]")}>
        <div className="space-y-1.5"><Label htmlFor="smtp-host">Mail server (SMTP host)</Label><Input id="smtp-host" value={form.host} onChange={set("host")} placeholder="smtp.example.com" autoComplete="off" /></div>
        <div className="space-y-1.5"><Label htmlFor="smtp-port">Port</Label><Input id="smtp-port" value={form.port} onChange={set("port")} inputMode="numeric" placeholder="587" /></div>
      </div>
      <div className={cn("grid gap-3", !compact && "sm:grid-cols-2")}>
        <div className="space-y-1.5"><Label htmlFor="smtp-user">Username</Label><Input id="smtp-user" value={form.username} onChange={set("username")} placeholder="you@company.com" autoComplete="off" /></div>
        <div className="space-y-1.5"><Label htmlFor="smtp-pass">Password {current?.hasPassword && <span className="text-muted-foreground font-normal">(leave empty to keep)</span>}</Label><Input id="smtp-pass" type="password" value={form.password} onChange={set("password")} placeholder={current?.hasPassword ? "••••••••" : "App password"} autoComplete="new-password" /></div>
      </div>
      <div className={cn("grid gap-3", !compact && "sm:grid-cols-2")}>
        <div className="space-y-1.5"><Label htmlFor="smtp-from">From</Label><Input id="smtp-from" value={form.from} onChange={set("from")} placeholder="Sendable Tests <you@company.com>" /></div>
        <div className="space-y-1.5"><Label htmlFor="smtp-test">Send a confirmation to <span className="text-muted-foreground font-normal">(optional)</span></Label><Input id="smtp-test" type="email" value={form.testTo} onChange={set("testTo")} placeholder="you@company.com" /></div>
      </div>
      {error && <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm" role="alert" data-testid="smtp-error">{error}</p>}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy !== null || !form.host.trim()}>{busy === "save" && <Loader2 className="animate-spin" />} {current ? "Check and update" : "Check and save"}</Button>
        <p className="text-muted-foreground text-xs">We sign in to the server first, so only working settings are saved. The password is encrypted.</p>
      </div>
    </form>
  );
}
