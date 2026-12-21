"use client";
import * as React from "react";
import { Loader2, Send, MailWarning } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import Link from "next/link";
import { SmtpForm, type SmtpSummary } from "@/components/mail/smtp-form";
import { findMergeTags } from "@/lib/personalize/merge-tags";
import { hasAmpscript } from "@/lib/personalize/ampscript";
import { renderPersonalized } from "@/lib/personalize/render";
import { useTestData } from "@/components/personalize/use-test-data";
import { TestDataPicker } from "@/components/personalize/test-data-picker";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SmtpState { account: SmtpSummary | null; server: boolean; tableMissing: boolean }

export function SendTest({ projectId, html, subject, smtp }: { projectId: string; html: string; subject: string; smtp: SmtpState }) {
  const configured = !!smtp.account || smtp.server;
  const [to, setTo] = React.useState("");
  const [includeText, setIncludeText] = React.useState(true);
  const [merge, setMerge] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const hasTags = React.useMemo(() => findMergeTags(html).length > 0 || hasAmpscript(html) || /%%[A-Za-z_]/.test(html), [html]);
  const data = useTestData();
  const recipients = to.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const invalid = recipients.filter((r) => !EMAIL_RE.test(r));

  if (!configured) {
    return (
      <div className="bg-card max-w-2xl space-y-4 rounded-xl border p-6">
        <div>
          <h3 className="flex items-center gap-2 font-semibold"><MailWarning className="size-4 text-amber-600" /> Connect a mail server to send tests</h3>
          <p className="text-muted-foreground text-sm">Test emails go out through your own mail account, so they arrive like real sends. Pick your provider, enter the details and Sendable checks them before saving.</p>
        </div>
        {smtp.tableMissing ? (
          <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">Your database needs the latest update first: in Supabase, open SQL Editor and run <code>supabase/upgrade.sql</code>, then reload. (Or set the SMTP_* variables in Vercel and redeploy.)</p>
        ) : (
          <SmtpForm current={null} serverConfigured={false} compact />
        )}
      </div>
    );
  }

  const send = async () => {
    setSending(true);
    try {
      const body = merge && hasTags ? renderPersonalized(html, data.row, data.tables).html : html;
      const res = await fetch("/api/test-send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId, to: recipients, subject, html: body, includeText }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      toast.success(`Test sent to ${json.accepted?.length ?? recipients.length} recipient${recipients.length === 1 ? "" : "s"}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-card max-w-2xl space-y-4 rounded-xl border p-6">
      <div>
        <h3 className="font-semibold">Send a test email</h3>
        <p className="text-muted-foreground text-sm">Send to real inboxes, including your team&apos;s phones and desktop apps, to confirm what the simulations show. The subject gets a [Test] prefix.</p>
        <p className="text-muted-foreground mt-1 text-xs">Sending {smtp.account ? <>through <strong>{smtp.account.host}</strong> as {smtp.account.from}</> : "through the server's mail settings"}. <Link href="/settings#test-sending" className="text-primary hover:underline">Change</Link></p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="to">Recipients (up to 10)</Label>
        <Textarea id="to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="me@company.com, designer@company.com" rows={3} />
        {invalid.length > 0 && <p className="text-destructive text-xs">Not valid: {invalid.join(", ")}</p>}
      </div>
      <div className="flex items-center gap-2"><Switch id="txt" checked={includeText} onCheckedChange={setIncludeText} /><Label htmlFor="txt" className="font-normal">Include a plain-text part</Label></div>
      {hasTags && <div className="flex items-center gap-2"><Switch id="merge" checked={merge} onCheckedChange={setMerge} /><Label htmlFor="merge" className="font-normal">Fill personalisation from test data</Label></div>}
      {hasTags && merge && <TestDataPicker tables={data.tables} table={data.table} rowIndex={data.rowIndex} onSelect={data.select} />}
      <Button onClick={send} disabled={sending || !recipients.length || recipients.length > 10 || invalid.length > 0}>
        {sending ? <Loader2 className="animate-spin" /> : <Send />} Send test
      </Button>
    </div>
  );
}
