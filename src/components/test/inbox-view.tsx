"use client";
import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, Monitor, Save, Smartphone, Sparkles, UserRound, Wand2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProjectMeta } from "@/lib/actions/projects";
import { toPlainText } from "@/lib/tools/transform";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { analyzeSubject, detectMergeSyntax, mergeField, type MergeSyntax, type SubjectReport } from "@/lib/email/subject-tips";
import { renderPersonalized } from "@/lib/personalize/render";
import { rowLabel, useTestData } from "@/components/personalize/use-test-data";

/** Approximate character budgets. Real truncation depends on font, screen width and client. */
const DESKTOP_ROW = 120;
const PHONE_SUBJECT = 38;
const PHONE_PREVIEW = 90;

function clip(text: string, n: number) {
  return text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text;
}

type Idea = { subject: string; preheader: string; angle: string };
const TONES = [
  { id: "friendly", label: "Friendly" }, { id: "professional", label: "Professional" }, { id: "playful", label: "Playful" },
  { id: "urgent", label: "Urgent" }, { id: "premium", label: "Premium" }, { id: "plain", label: "Plain and clear" },
] as const;

export function InboxView({ projectId, html, subject, preheader, onChange, aiConfigured = true }: { projectId: string; html: string; subject: string; preheader: string; onChange: (m: { subject: string; preheader: string }) => void; aiConfigured?: boolean }) {
  const [from, setFrom] = React.useState("Your Brand");
  const [saving, setSaving] = React.useState(false);
  const bodyText = React.useMemo(() => toPlainText(html).replace(/\s+/g, " ").trim(), [html]);
  const data = useTestData();
  const syntax = React.useMemo(() => detectMergeSyntax(html), [html]);
  const fields = React.useMemo(() => {
    const cols = data.table?.columns ?? [];
    const rank = (c: string) => (/first|fname/i.test(c) ? 0 : /last|lname|^name$|full/i.test(c) ? 1 : /city|company|country|plan|tier|points|product/i.test(c) ? 2 : 3);
    return cols.filter((c) => !/url|unsub|key$|^id$|_id$|email/i.test(c)).sort((x, y) => rank(x) - rank(y)).slice(0, 12);
  }, [data.table]);
  const [usePersonal, setUsePersonal] = React.useState(true);
  const personal = (text: string) => (usePersonal && text ? renderPersonalized(text, data.row, data.tables).html.replace(/<[^>]+>/g, "") : text);

  const subjectRef = React.useRef<HTMLInputElement>(null);
  const preRef = React.useRef<HTMLInputElement>(null);
  const insert = (target: "subject" | "preheader", tag: string) => {
    const el = target === "subject" ? subjectRef.current : preRef.current;
    const cur = target === "subject" ? subject : preheader;
    const at = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? at;
    const next = cur.slice(0, at) + tag + cur.slice(end);
    onChange(target === "subject" ? { subject: next, preheader } : { subject, preheader: next });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + tag.length, at + tag.length); });
  };

  const report = React.useMemo(() => analyzeSubject(subject, preheader, bodyText), [subject, preheader, bodyText]);
  const preview = personal(preheader.trim()) || bodyText;
  const subj = personal(subject.trim()) || "(no subject)";

  // AI ideas
  const [tone, setTone] = React.useState<string>("friendly");
  const [goal, setGoal] = React.useState("");
  const [emoji, setEmoji] = React.useState(false);
  const [aiField, setAiField] = React.useState<string>("none");
  const [ideas, setIdeas] = React.useState<Idea[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const generate = async () => {
    setLoading(true);
    try {
      const body = { html, tone, goal: goal.trim() || undefined, emoji, current: subject.trim() || undefined, currentPreheader: preheader.trim() || undefined, personalize: aiField !== "none" ? mergeField(aiField, syntax) : undefined, count: 6 };
      const res = await fetch("/api/ai/subjects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setIdeas(json.variants);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    const r = await updateProjectMeta(projectId, { subject: subject.trim() || null, preheader: preheader.trim() || null });
    setSaving(false);
    if (r.ok) toast.success("Subject and preview text saved");
    else toast.error(r.error);
  };

  const subjLen = subject.trim().length;
  const preLen = preheader.trim().length;
  const hasTags = /%%|\{\{|\*\|/.test(subject + preheader);
  return (
    <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
      <div className="space-y-4">
        <div className="bg-card space-y-4 rounded-xl border p-4">
          <div className="space-y-1.5">
            <Label htmlFor="from">From name <span className="text-muted-foreground font-normal">(preview only)</span></Label>
            <Input id="from" value={from} onChange={(e) => setFrom(e.target.value)} maxLength={80} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="subject">Subject line</Label>
              <FieldMenu fields={fields} syntax={syntax} onPick={(t) => insert("subject", t)} />
            </div>
            <Input ref={subjectRef} id="subject" value={subject} onChange={(e) => onChange({ subject: e.target.value, preheader })} maxLength={250} placeholder="What's this email about?" />
            <p className={cn("text-xs", subjLen > 60 ? "text-amber-600" : "text-muted-foreground")}>{subjLen} characters · aim for 30–60 so phones show it all</p>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="preheader">Preview text (preheader)</Label>
              <FieldMenu fields={fields} syntax={syntax} onPick={(t) => insert("preheader", t)} />
            </div>
            <Input ref={preRef} id="preheader" value={preheader} onChange={(e) => onChange({ subject, preheader: e.target.value })} maxLength={250} placeholder="The line shown after the subject" />
            <p className={cn("text-xs", preLen && (preLen < 40 || preLen > 130) ? "text-amber-600" : "text-muted-foreground")}>
              {preLen} characters · 40–130 works well. {!preLen && "Without it, inboxes show the first text in your email."}
            </p>
          </div>
          {hasTags && (
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>Preview with test data <span className="text-muted-foreground text-xs">({rowLabel(data.row, data.rowIndex)})</span></span>
              <Switch checked={usePersonal} onCheckedChange={setUsePersonal} aria-label="Preview with test data" />
            </label>
          )}
          <p className="text-muted-foreground text-xs">To show this preview text in inboxes, put it in a hidden element at the top of your HTML body. The subject is set by your sending platform.</p>
          <Button onClick={save} disabled={saving} className="w-full">{saving ? <Loader2 className="animate-spin" /> : <Save />} Save subject and preview text</Button>
        </div>

        <ScoreCard report={report} />

        <div className="bg-card space-y-3 rounded-xl border p-4" data-testid="subject-ai">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="text-primary size-4" /> Ideas with AI</h3>
          {!aiConfigured ? (
            <p className="text-muted-foreground text-sm">AI isn&apos;t switched on for this workspace yet.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Tone</Label>
                  <Select value={tone} onValueChange={setTone}>
                    <SelectTrigger className="w-full" size="sm" aria-label="Tone"><SelectValue /></SelectTrigger>
                    <SelectContent>{TONES.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Personalise with</Label>
                  <Select value={aiField} onValueChange={setAiField}>
                    <SelectTrigger className="w-full" size="sm" aria-label="Personalise with"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No personalisation</SelectItem>
                      {fields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Input value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={300} placeholder="Goal (optional), e.g. get people to book a demo" className="h-8 text-sm" aria-label="Goal" />
              <label className="flex items-center justify-between gap-2 text-sm">Allow emoji <Switch checked={emoji} onCheckedChange={setEmoji} aria-label="Allow emoji" /></label>
              <Button onClick={generate} disabled={loading} variant="outline" className="w-full" data-testid="subject-generate">{loading ? <Loader2 className="animate-spin" /> : <Wand2 />} {ideas ? "More ideas" : "Suggest subject lines"}</Button>
              {ideas && (
                <ul className="stagger space-y-2" data-testid="subject-ideas">
                  {ideas.map((v, i) => {
                    const sc = analyzeSubject(v.subject, v.preheader, bodyText).score;
                    return (
                      <li key={`${v.subject}-${i}`} className="hover:border-primary/50 rounded-lg border p-2.5 text-sm transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 font-medium">{v.subject}</p>
                          <span className={cn("shrink-0 rounded px-1.5 text-[11px] font-semibold tabular-nums", scoreTone(sc))} title="Checklist score">{sc}</span>
                        </div>
                        <p className="text-muted-foreground mt-0.5 text-xs">{v.preheader}</p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-[10px]">{v.angle}</span>
                          <button type="button" className="text-primary ml-auto text-xs font-medium hover:underline" onClick={() => onChange({ subject: v.subject, preheader })}>Use subject</button>
                          <button type="button" className="text-primary text-xs font-medium hover:underline" onClick={() => onChange({ subject: v.subject, preheader: v.preheader })}>Use both</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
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

const scoreTone = (n: number) => (n >= 80 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : n >= 60 ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-red-500/15 text-red-700 dark:text-red-300");

function ScoreCard({ report }: { report: SubjectReport }) {
  const order = { bad: 0, warn: 1, good: 2 } as const;
  const tips = [...report.tips].sort((a, b) => order[a.level] - order[b.level]);
  return (
    <div className="bg-card space-y-3 rounded-xl border p-4" data-testid="subject-score">
      <div className="flex items-center gap-3">
        <div className="relative size-12 shrink-0">
          <svg viewBox="0 0 36 36" className="size-12 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" className="stroke-muted" strokeWidth="3" />
            <circle cx="18" cy="18" r="15.5" fill="none" className={cn("transition-[stroke-dasharray] duration-500", report.score >= 80 ? "stroke-emerald-500" : report.score >= 60 ? "stroke-amber-500" : "stroke-red-500")} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(report.score / 100) * 97.4} 97.4`} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">{report.score}</span>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Inbox checklist</h3>
          <p className="text-muted-foreground text-xs">Updates as you type. A guide, not a prediction of opens.</p>
        </div>
      </div>
      <ul className="space-y-1.5 text-sm">
        {tips.map((t, i) => (
          <li key={i} className="flex items-start gap-2">
            {t.level === "good" ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" /> : t.level === "warn" ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" /> : <XCircle className="mt-0.5 size-3.5 shrink-0 text-red-600" />}
            <span><span className="text-muted-foreground text-xs">{t.field === "subject" ? "Subject" : "Preview"} · </span>{t.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FieldMenu({ fields, syntax, onPick }: { fields: string[]; syntax: MergeSyntax; onPick: (tag: string) => void }) {
  if (!fields.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"><UserRound className="size-3" /> Personalise</button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">Insert a field from your test data</DropdownMenuLabel>
        {fields.map((f) => (
          <DropdownMenuItem key={f} onSelect={() => onPick(mergeField(f, syntax))}>
            <span className="truncate">{f}</span><span className="text-muted-foreground ml-auto font-mono text-[10px]">{mergeField(f, syntax)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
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
