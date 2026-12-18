"use client";
import * as React from "react";
import { Loader2, Save, Smartphone, Monitor, Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProjectMeta } from "@/lib/actions/projects";
import { toPlainText } from "@/lib/tools/transform";
import { cn } from "@/lib/utils";

/** Approximate character budgets. Real truncation depends on font, screen width and client. */
const DESKTOP_ROW = 120;
const PHONE_SUBJECT = 38;
const PHONE_PREVIEW = 90;

function clip(text: string, n: number) {
  return text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text;
}

export function InboxView({ projectId, html, subject, preheader, onChange }: { projectId: string; html: string; subject: string; preheader: string; onChange: (m: { subject: string; preheader: string }) => void }) {
  const [from, setFrom] = React.useState("Your Brand");
  const [saving, setSaving] = React.useState(false);
  const bodyText = React.useMemo(() => toPlainText(html).replace(/\s+/g, " ").trim(), [html]);
  const preview = preheader.trim() || bodyText;
  const subj = subject.trim() || "(no subject)";

  const save = async () => {
    setSaving(true);
    const r = await updateProjectMeta(projectId, { subject: subject.trim() || null, preheader: preheader.trim() || null });
    setSaving(false);
    if (r.ok) toast.success("Subject and preview text saved");
    else toast.error(r.error);
  };

  const subjLen = subject.trim().length;
  const preLen = preheader.trim().length;
  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="bg-card space-y-4 rounded-xl border p-4">
        <div className="space-y-1.5">
          <Label htmlFor="from">From name <span className="text-muted-foreground font-normal">(preview only)</span></Label>
          <Input id="from" value={from} onChange={(e) => setFrom(e.target.value)} maxLength={80} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="subject">Subject line</Label>
          <Input id="subject" value={subject} onChange={(e) => onChange({ subject: e.target.value, preheader })} maxLength={250} placeholder="What's this email about?" />
          <p className={cn("text-xs", subjLen > 60 ? "text-amber-600" : "text-muted-foreground")}>{subjLen} characters · aim for 30–60 so phones show it all</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="preheader">Preview text (preheader)</Label>
          <Input id="preheader" value={preheader} onChange={(e) => onChange({ subject, preheader: e.target.value })} maxLength={250} placeholder="The line shown after the subject" />
          <p className={cn("text-xs", preLen && (preLen < 40 || preLen > 130) ? "text-amber-600" : "text-muted-foreground")}>
            {preLen} characters · 40–130 works well. {!preLen && "Without it, inboxes show the first text in your email."}
          </p>
        </div>
        <p className="text-muted-foreground text-xs">To show this preview text in inboxes, put it in a hidden element at the top of your HTML body. The subject is set by your sending platform.</p>
        <Button onClick={save} disabled={saving} className="w-full">{saving ? <Loader2 className="animate-spin" /> : <Save />} Save subject and preview text</Button>
      </div>

      <div className="space-y-6">
        <section>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Monitor className="size-4" /> Desktop inbox</h3>
          <div className="bg-card divide-y overflow-hidden rounded-xl border text-sm">
            <InboxRowDesktop from="Newsletter" subject="Your weekly roundup" preview="Here's what happened this week across the team…" muted />
            <InboxRowDesktop from={from} subject={subj} preview={preview} />
            <InboxRowDesktop from="Billing" subject="Your receipt" preview="Thanks for your payment. Your receipt is attached." muted />
          </div>
        </section>
        <section>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Smartphone className="size-4" /> Phone inbox</h3>
          <div className="bg-card w-[360px] max-w-full divide-y overflow-hidden rounded-[1.5rem] border-4 border-neutral-800 text-sm">
            <InboxRowPhone from={from} subject={subj} preview={preview} />
            <InboxRowPhone from="Newsletter" subject="Your weekly roundup" preview="Here's what happened this week across the team…" muted />
          </div>
        </section>
        <p className="text-muted-foreground flex items-start gap-2 text-xs"><Info className="mt-0.5 size-3.5 shrink-0" /> Cut-off points are approximate. Each inbox truncates by pixel width, which depends on the font and screen.</p>
      </div>
    </div>
  );
}

function InboxRowDesktop({ from, subject, preview, muted }: { from: string; subject: string; preview: string; muted?: boolean }) {
  const subjShown = clip(subject, DESKTOP_ROW);
  const rest = Math.max(0, DESKTOP_ROW - subjShown.length - 3);
  return (
    <div className={cn("flex items-center gap-4 px-4 py-2.5", muted ? "text-muted-foreground" : "bg-primary/5")}>
      <span className={cn("w-40 shrink-0 truncate", !muted && "font-semibold")}>{from}</span>
      <span className="min-w-0 flex-1 truncate">
        <span className={cn(!muted && "text-foreground font-semibold")}>{subjShown}</span>
        {rest > 0 && <span className="text-muted-foreground"> – {clip(preview, rest)}</span>}
      </span>
      <span className="text-muted-foreground shrink-0 text-xs">9:41 AM</span>
    </div>
  );
}

function InboxRowPhone({ from, subject, preview, muted }: { from: string; subject: string; preview: string; muted?: boolean }) {
  return (
    <div className={cn("px-4 py-3", !muted && "bg-primary/5", muted && "text-muted-foreground")}>
      <div className="flex justify-between"><span className={cn("truncate", !muted && "font-semibold")}>{from}</span><span className="text-muted-foreground text-xs">9:41</span></div>
      <p className={cn("truncate", !muted && "font-medium")}>{clip(subject, PHONE_SUBJECT)}</p>
      <p className="text-muted-foreground line-clamp-2 text-xs">{clip(preview, PHONE_PREVIEW)}</p>
    </div>
  );
}
