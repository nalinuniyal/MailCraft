"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Loader2, XCircle, MinusCircle, Rocket, FileCheck2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { IssueList } from "@/components/analysis/issue-list";
import { extractUrls, type LinkStatus } from "@/lib/email/link-check-types";
import { buildQaReport, type QaReport } from "@/lib/email/qa";
import { createQaReport } from "@/lib/actions/reports";
import type { CompatibilityResult } from "@/lib/email/compat";
import type { Issue } from "@/lib/email/types";
import { byteLength, cn, formatBytes } from "@/lib/utils";

const GMAIL_CLIP_BYTES = 102 * 1024;

type StepId = "analyze" | "links" | "ai";
type StepState = "idle" | "running" | "done" | "failed" | "skipped";

interface RunResult {
  html: string;
  validation: Issue[];
  compatibility: CompatibilityResult;
  deliverability: Issue[];
  links: LinkStatus[] | null;
  ai: { model: string; summary: string; issues: Issue[]; reportId: string } | null;
  report: QaReport;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json as T;
}

export interface ReadinessItem { label: string; ok: boolean | null; detail: string }

export function readiness(r: RunResult, meta: { subject: string; preheader: string }): ReadinessItem[] {
  const blocking = r.report.issues.filter((i) => i.severity === "critical" || i.severity === "high").length;
  const size = byteLength(r.html);
  const broken = r.links?.filter((l) => !l.ok).length ?? 0;
  return [
    { label: "Subject line", ok: meta.subject.trim().length > 0, detail: meta.subject.trim() ? `"${meta.subject.trim()}"` : "Add one in the Subject & preview tab." },
    { label: "Preview text (preheader)", ok: meta.preheader.trim().length > 0, detail: meta.preheader.trim() ? "Set." : "Add preview text so inboxes don't show stray body copy." },
    { label: "No critical or high issues", ok: blocking === 0, detail: blocking ? `${blocking} to fix below.` : "Nothing blocking." },
    { label: "Links and images respond", ok: r.links ? broken === 0 : null, detail: r.links ? (broken ? `${broken} of ${r.links.length} failed.` : `${r.links.length} checked.`) : "No absolute links or images to check." },
    { label: "Unsubscribe link", ok: !r.deliverability.some((i) => i.ruleId === "no-unsubscribe"), detail: "Required for marketing email (CAN-SPAM, GDPR, Gmail/Yahoo bulk sender rules)." },
    { label: "Under Gmail's clipping limit", ok: size < GMAIL_CLIP_BYTES, detail: `${formatBytes(size)} of about 102 KB.` },
    { label: "CSS works in key clients", ok: r.compatibility.keySummary.unsupported === 0, detail: r.compatibility.keySummary.unsupported ? `${r.compatibility.keySummary.unsupported} features unsupported in at least one key client.` : "No unsupported features in key clients." },
  ];
}

export function PrepareForSend({ html, projectId, subject, preheader, aiConfigured, onGoTo }: { html: string; projectId: string; subject: string; preheader: string; aiConfigured: boolean; onGoTo: (tab: string) => void }) {
  const [steps, setSteps] = React.useState<Record<StepId, StepState>>({ analyze: "idle", links: "idle", ai: "idle" });
  const [useAi, setUseAi] = React.useState(false);
  const [result, setResult] = React.useState<RunResult | null>(null);
  const router = useRouter();
  const [running, setRunning] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const stale = result && result.html !== html;

  const run = async () => {
    setRunning(true);
    setResult(null);
    const set = (id: StepId, s: StepState) => setSteps((p) => ({ ...p, [id]: s }));
    setSteps({ analyze: "running", links: "idle", ai: useAi && aiConfigured ? "idle" : "skipped" });
    try {
      const analysis = await postJson<{ validation: Issue[]; compatibility: CompatibilityResult; deliverability: Issue[] }>("/api/analyze", { html, subject, preheader });
      set("analyze", "done");

      set("links", "running");
      let links: LinkStatus[] | null = null;
      const items = extractUrls(html);
      if (items.length) {
        try {
          links = (await postJson<{ results: LinkStatus[] }>("/api/links/check", { items })).results;
          set("links", "done");
        } catch (e) {
          set("links", "failed");
          toast.error(`Link check failed: ${(e as Error).message}`);
        }
      } else set("links", "skipped");

      let ai: RunResult["ai"] = null;
      if (useAi && aiConfigured) {
        set("ai", "running");
        try {
          const r = await postJson<{ reportId: string | null; model: string; summary: string; issues: Issue[] }>("/api/ai/analyze", { html, projectId });
          ai = { model: r.model, summary: r.summary, issues: r.issues, reportId: r.reportId ?? "" };
          set("ai", "done");
        } catch (e) {
          set("ai", "failed");
          toast.error(`AI review failed: ${(e as Error).message}`);
        }
      }
      const report = buildQaReport({ title: "Pre-send check", html, validation: analysis.validation, compat: analysis.compatibility, links, ai, extra: analysis.deliverability });
      setResult({ html, validation: analysis.validation, compatibility: analysis.compatibility, deliverability: analysis.deliverability, links, ai, report });
    } catch (e) {
      set("analyze", "failed");
      toast.error(`Checks failed: ${(e as Error).message}`);
    } finally {
      setRunning(false);
    }
  };

  const save = async () => {
    if (!result) return;
    setSaving(true);
    const r = await createQaReport({ projectId, html: result.html, links: result.links });
    setSaving(false);
    if (r.ok) toast.success("QA report saved", { action: { label: "Open", onClick: () => router.push(`/reports/${r.id}`) } });
    else toast.error(r.error);
  };

  const items = result ? readiness(result, { subject, preheader }) : [];
  const ready = items.length > 0 && items.every((i) => i.ok !== false);
  const issues = result?.report.issues ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      <div className="space-y-4">
        <div className="bg-card rounded-xl border p-4">
          <h3 className="flex items-center gap-2 font-semibold"><Rocket className="text-primary size-4" /> Prepare for send</h3>
          <p className="text-muted-foreground mt-1 text-sm">One click runs every check, then tells you what&apos;s left before you hit send.</p>
          <ol className="mt-4 space-y-2.5 text-sm">
            <StepRow state={steps.analyze} label="HTML, accessibility, CSS support and spam signals" />
            <StepRow state={steps.links} label="Links and images" />
            <StepRow state={steps.ai} label={aiConfigured ? "AI review" : "AI review (no AI key set up)"} />
          </ol>
          {aiConfigured && (
            <div className="mt-4 flex items-center gap-2">
              <Switch id="use-ai" checked={useAi} onCheckedChange={setUseAi} disabled={running} />
              <Label htmlFor="use-ai" className="text-sm font-normal">Include AI review <span className="text-muted-foreground">(slower)</span></Label>
            </div>
          )}
          <Button className="mt-4 w-full" onClick={run} disabled={running} data-testid="run-checks">
            {running ? <Loader2 className="animate-spin" /> : <Sparkles />} {result ? "Run again" : "Run all checks"}
          </Button>
        </div>

        {result && (
          <div className={cn("rounded-xl border p-4", ready ? "border-emerald-500/40 bg-emerald-500/5" : "bg-card")} data-testid="readiness">
            <div className="flex items-baseline justify-between">
              <h3 className="font-semibold">{ready ? "Ready to send" : "Not ready yet"}</h3>
              <span className="text-2xl font-bold tabular-nums">{result.report.score}<span className="text-muted-foreground text-sm font-normal">/100</span></span>
            </div>
            {stale && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">The email changed since this run. Run again for current results.</p>}
            <ul className="mt-3 space-y-2 text-sm">
              {items.map((i) => (
                <li key={i.label} className="flex gap-2">
                  {i.ok === null ? <MinusCircle className="text-muted-foreground mt-0.5 size-4 shrink-0" /> : i.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <XCircle className="text-destructive mt-0.5 size-4 shrink-0" />}
                  <span><span className="font-medium">{i.label}</span><span className="text-muted-foreground block text-xs">{i.detail}</span></span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={save} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <FileCheck2 />} Save QA report</Button>
              <Button size="sm" variant="outline" onClick={() => onGoTo("send")}>Send a test</Button>
              <Button size="sm" variant="outline" asChild><Link href="/salesforce">Salesforce</Link></Button>
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0">
        {!result ? (
          <div className="text-muted-foreground flex h-full min-h-60 items-center justify-center rounded-xl border border-dashed p-10 text-center text-sm">
            Run the checks to see issues, grouped by severity, with a fix for each.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {result.report.sections.filter((s) => s.key !== "ai" || result.ai).map((s) => (
                <div key={s.key} className="bg-card rounded-lg border p-3">
                  <p className="text-muted-foreground text-xs">{s.title}</p>
                  <p className={cn("text-sm font-semibold", s.status === "pass" && "text-emerald-600", s.status === "fail" && "text-destructive", s.status === "warn" && "text-amber-600")}>
                    {s.status === "not-run" ? "Not run" : s.status === "pass" ? "Pass" : `${s.issueIds.length} issue${s.issueIds.length === 1 ? "" : "s"}`}
                  </p>
                </div>
              ))}
            </div>
            {result.ai && <p className="bg-primary/5 rounded-lg border p-3 text-sm"><span className="font-medium">AI summary ({result.ai.model}):</span> {result.ai.summary}</p>}
            <IssueList issues={issues} empty={<p className="text-muted-foreground p-6 text-center text-sm">No issues found.</p>} />
          </div>
        )}
      </div>
    </div>
  );
}

function StepRow({ state, label }: { state: StepState; label: string }) {
  const Icon = state === "running" ? Loader2 : state === "done" ? CheckCircle2 : state === "failed" ? XCircle : state === "skipped" ? MinusCircle : Circle;
  return (
    <li className="flex items-center gap-2">
      <Icon className={cn("size-4 shrink-0", state === "running" && "text-primary animate-spin", state === "done" && "text-emerald-600", state === "failed" && "text-destructive", (state === "idle" || state === "skipped") && "text-muted-foreground")} />
      <span className={cn(state === "skipped" && "text-muted-foreground line-through")}>{label}</span>
    </li>
  );
}
