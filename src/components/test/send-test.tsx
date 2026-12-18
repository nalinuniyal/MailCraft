"use client";
import * as React from "react";
import { Loader2, Send, MailWarning } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { renderMergePreview, DEFAULT_SAMPLE_DATA, findMergeTags } from "@/lib/personalize/merge-tags";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SendTest({ projectId, html, subject, configured }: { projectId: string; html: string; subject: string; configured: boolean }) {
  const [to, setTo] = React.useState("");
  const [includeText, setIncludeText] = React.useState(true);
  const [merge, setMerge] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const hasTags = React.useMemo(() => findMergeTags(html).length > 0, [html]);
  const recipients = to.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const invalid = recipients.filter((r) => !EMAIL_RE.test(r));

  if (!configured) {
    return (
      <div className="bg-card max-w-2xl space-y-3 rounded-xl border p-6">
        <h3 className="flex items-center gap-2 font-semibold"><MailWarning className="size-4 text-amber-600" /> Test sends aren&apos;t set up yet</h3>
        <p className="text-muted-foreground text-sm">Sendable sends test emails through your own SMTP server, so tests come from your domain. Ask whoever deploys Sendable to add these environment variables, then redeploy:</p>
        <pre className="bg-muted overflow-auto rounded-lg p-3 text-xs">{`SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM="Sendable Tests <tests@yourdomain.com>"`}</pre>
        <p className="text-muted-foreground text-xs">Any SMTP service works: Google Workspace, Microsoft 365, Amazon SES, SendGrid, Mailgun, Postmark or Resend.</p>
      </div>
    );
  }

  const send = async () => {
    setSending(true);
    try {
      const body = merge && hasTags ? renderMergePreview(html, DEFAULT_SAMPLE_DATA).html : html;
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
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="to">Recipients (up to 10)</Label>
        <Textarea id="to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="me@company.com, designer@company.com" rows={3} />
        {invalid.length > 0 && <p className="text-destructive text-xs">Not valid: {invalid.join(", ")}</p>}
      </div>
      <div className="flex items-center gap-2"><Switch id="txt" checked={includeText} onCheckedChange={setIncludeText} /><Label htmlFor="txt" className="font-normal">Include a plain-text part</Label></div>
      {hasTags && <div className="flex items-center gap-2"><Switch id="merge" checked={merge} onCheckedChange={setMerge} /><Label htmlFor="merge" className="font-normal">Fill merge tags with sample data</Label></div>}
      <Button onClick={send} disabled={sending || !recipients.length || recipients.length > 10 || invalid.length > 0}>
        {sending ? <Loader2 className="animate-spin" /> : <Send />} Send test
      </Button>
    </div>
  );
}
