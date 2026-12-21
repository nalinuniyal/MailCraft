"use client";
import * as React from "react";
import { Copy, Loader2, Pencil, Plus, Braces, AlertTriangle, CheckCircle2, ListChecks, XCircle, Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PreviewFrame } from "@/components/preview/email-preview";
import { buildPreviewDocument } from "@/lib/rendering/preview";
import { findMergeTags, lintMergeTags } from "@/lib/personalize/merge-tags";
import { AMPSCRIPT_SNIPPETS, PERSONALIZATION_SNIPPETS, type Snippet } from "@/lib/personalize/snippets";
import { renderPersonalized } from "@/lib/personalize/render";
import { getProjectHtml } from "@/lib/actions/projects";
import { SeverityBadge } from "@/components/analysis/severity";
import { cn } from "@/lib/utils";
import { useTestData, rowLabel, SAMPLE_ID } from "./use-test-data";
import { TestDataPicker } from "./test-data-picker";
import { DataSetEditor } from "./data-set-editor";
import type { DataSet } from "@/lib/actions/data-sets";

const SAMPLES = {
  tags: `<p>Hi {{ first_name | default: "there" }},</p>
<p>Thanks for shopping with {{ company }}. Your order ships to {{ city }}.</p>
<p><a href="{{ unsubscribe_url }}">Unsubscribe</a></p>`,
  ampscript: `%%[
VAR @first, @tier
SET @first = AttributeValue("FirstName")
IF Empty(@first) THEN SET @first = "there" ENDIF
SET @tier = AttributeValue("Tier")
]%%
<p>Hi %%=ProperCase(@first)=%%,</p>
%%[ IF @tier == "Gold" THEN ]%%
<p>As a Gold member you have %%=FormatNumber(Points, "N0")=%% points to spend.</p>
%%[ ELSEIF @tier == "Silver" THEN ]%%
<p>You're %%=Subtract(1000, Points)=%% points away from Gold.</p>
%%[ ELSE ]%%
<p>Join our rewards programme today.</p>
%%[ ENDIF ]%%
<p style="font-size:12px">Sent to %%emailaddr%% · <a href="%%unsub_center_url%%">Unsubscribe</a></p>`,
};

export function PersonalizeWorkbench({ projects }: { projects: { id: string; name: string }[] }) {
  const [source, setSource] = React.useState(SAMPLES.ampscript);
  const [projectId, setProjectId] = React.useState<string>("sample-ampscript");
  const [loading, setLoading] = React.useState(false);
  const data = useTestData();
  const [editor, setEditor] = React.useState<{ open: boolean; set: DataSet | null }>({ open: false, set: null });
  const [checks, setChecks] = React.useState<{ row: number; label: string; errors: number; warnings: number; missing: string[] }[] | null>(null);

  const result = React.useMemo(() => renderPersonalized(source, data.row, data.tables), [source, data.row, data.tables]);
  const tags = React.useMemo(() => findMergeTags(source), [source]);
  const lint = React.useMemo(() => lintMergeTags(source), [source]);
  const doc = React.useMemo(() => buildPreviewDocument(result.html, { client: "none", dark: false, blockRemoteImages: false }).doc, [result.html]);
  const errors = result.issues.filter((i) => i.severity === "error");
  const warnings = result.issues.filter((i) => i.severity === "warning");

  React.useEffect(() => {
    // Results go stale when the email or table changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChecks(null);
  }, [source, data.table]);

  const load = async (id: string) => {
    setProjectId(id);
    if (id === "sample-ampscript") return setSource(SAMPLES.ampscript);
    if (id === "sample-tags") return setSource(SAMPLES.tags);
    setLoading(true);
    const r = await getProjectHtml(id);
    setLoading(false);
    if (r.ok) setSource(r.data.html);
    else toast.error(r.error);
  };

  const checkAll = () => {
    setChecks(data.table.rows.map((row, i) => {
      const r = renderPersonalized(source, row, data.tables);
      return { row: i, label: rowLabel(row, i), errors: r.issues.filter((x) => x.severity === "error").length, warnings: r.issues.filter((x) => x.severity === "warning").length, missing: r.missing };
    }));
  };

  const onSaved = (s: DataSet) => {
    data.setSets((list) => [s, ...list.filter((x) => x.id !== s.id)]);
    data.select(s.id, 0);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="space-y-4">
        <div className="bg-card space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={projectId} onValueChange={load}>
              <SelectTrigger className="w-64" aria-label="Email to preview"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sample-ampscript">Sample: AMPscript</SelectItem>
                <SelectItem value="sample-tags">Sample: merge tags</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {loading && <Loader2 className="size-4 animate-spin" />}
            <span className="text-muted-foreground ml-auto text-xs">{result.hasAmpscript ? "AMPscript · " : ""}{tags.length} merge tags</span>
          </div>
          <Textarea value={source} onChange={(e) => setSource(e.target.value)} className="h-64 font-mono text-xs [field-sizing:fixed]" aria-label="Email HTML" spellCheck={false} />
          <p className="text-muted-foreground text-xs">Edits here are for trying things out and aren&apos;t saved. Runs AMPscript (<code>%%[ ]%%</code>, <code>%%= =%%</code>, <code>%%Field%%</code>) and generic tags (<code>{"{{ name }}"}</code>, <code>*|NAME|*</code>) against your test data.</p>
        </div>

        <div className="bg-card space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Test data</h3>
            <div className="flex gap-2">
              {data.table.id !== SAMPLE_ID && <Button size="sm" variant="ghost" onClick={() => setEditor({ open: true, set: data.sets.find((s) => s.id === data.table.id) ?? null })}><Pencil /> Edit table</Button>}
              <Button size="sm" variant="outline" onClick={() => setEditor({ open: true, set: null })} data-testid="new-data-set"><Plus /> New table</Button>
            </div>
          </div>
          <TestDataPicker tables={data.tables} table={data.table} rowIndex={data.rowIndex} onSelect={data.select} />
          {data.error && <p className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">{data.error}</p>}
          {data.table.id === SAMPLE_ID && <p className="text-muted-foreground text-xs">These are built-in sample subscribers. Add your own table (type it in, paste from a spreadsheet, or import a CSV export of your data extension) to check your real fields.</p>}
          <dl className="grid max-h-48 grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-3 gap-y-1 overflow-y-auto rounded-lg border p-2 text-xs" data-testid="row-values">
            {data.table.columns.map((c) => (
              <React.Fragment key={c}>
                <dt className="text-muted-foreground truncate font-mono">{c}</dt>
                <dd className="truncate">{data.row[c] || <span className="text-muted-foreground italic">empty</span>}</dd>
              </React.Fragment>
            ))}
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={checkAll} disabled={!data.table.rows.length} data-testid="check-all-rows"><ListChecks /> Check every row ({data.table.rows.length})</Button>
            {checks && <span className="text-muted-foreground text-xs">{checks.filter((c) => !c.errors && !c.missing.length).length} of {checks.length} rows fully filled</span>}
          </div>
          {checks && (
            <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border text-xs" data-testid="row-checks">
              {checks.map((c) => (
                <li key={c.row}>
                  <button type="button" onClick={() => data.select(data.table.id, c.row)} className={cn("hover:bg-muted/50 flex w-full items-center gap-2 px-3 py-2 text-left", c.row === data.rowIndex && "bg-primary/5")}>
                    {c.errors ? <XCircle className="text-destructive size-4 shrink-0" /> : c.missing.length || c.warnings ? <AlertTriangle className="size-4 shrink-0 text-amber-600" /> : <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />}
                    <span className="w-8 tabular-nums">{c.row + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    <span className="text-muted-foreground truncate">{c.errors ? `${c.errors} error${c.errors > 1 ? "s" : ""}` : c.missing.length ? `Blank: ${c.missing.slice(0, 3).join(", ")}${c.missing.length > 3 ? "…" : ""}` : "OK"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-card rounded-xl border p-4">
          <h3 className="mb-3 font-semibold">Snippets</h3>
          <Tabs defaultValue="ampscript">
            <TabsList><TabsTrigger value="ampscript">AMPscript</TabsTrigger><TabsTrigger value="tags">Merge tags</TabsTrigger></TabsList>
            <TabsContent value="ampscript"><SnippetGrid snippets={AMPSCRIPT_SNIPPETS} /></TabsContent>
            <TabsContent value="tags"><SnippetGrid snippets={PERSONALIZATION_SNIPPETS} /></TabsContent>
          </Tabs>
        </div>
      </div>

      <div className="space-y-4">
        <div className="bg-card rounded-xl border p-4">
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><Braces className="text-primary size-4" /> What {rowLabel(data.row, data.rowIndex)} sees</h3>
          <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
            {errors.length > 0 && <Badge variant="outline" className="border-destructive/50 text-destructive">{errors.length} script error{errors.length > 1 ? "s" : ""}</Badge>}
            {result.missing.map((n) => <Badge key={`m-${n}`} variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">{n}: blank</Badge>)}
            {result.usedFallback.map((n) => <Badge key={`d-${n}`} variant="outline" className="border-sky-500/40">{n}: fallback used</Badge>)}
            {warnings.length > 0 && <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">{warnings.length} warning{warnings.length > 1 ? "s" : ""}</Badge>}
            {!errors.length && !result.missing.length && <Badge variant="outline" className="border-emerald-500/40">Every field filled</Badge>}
          </div>
          <div className="h-[460px] overflow-hidden rounded-lg border bg-white">
            <PreviewFrame doc={doc} width="100%" title="Personalized preview" />
          </div>
          <p className="text-muted-foreground mt-2 flex items-start gap-1.5 text-xs"><Info className="mt-0.5 size-3.5 shrink-0" /> AMPscript runs in Sendable&apos;s preview engine, which covers the common functions. Platform-only functions (ContentBlockByKey, HTTPGet, Salesforce objects) are flagged rather than guessed, so confirm final sends in your platform.</p>
        </div>
        <div className="bg-card rounded-xl border p-4" data-testid="script-issues">
          <h3 className="mb-2 font-semibold">Script and merge tag checks</h3>
          {result.issues.length === 0 && lint.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" /> No problems found for this row.</p>
          ) : (
            <ul className="space-y-2">
              {result.issues.map((i, n) => (
                <li key={`a${n}`} className="flex gap-2 text-sm">
                  {i.severity === "error" ? <XCircle className="text-destructive mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />}
                  <div><span className="font-medium">{i.message}</span>{i.line > 0 && <span className="text-muted-foreground"> · line {i.line}</span>}</div>
                </li>
              ))}
              {lint.map((i, n) => (
                <li key={`l${n}`} className="flex gap-2 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div><span className="font-medium">{i.title}</span> <SeverityBadge severity={i.severity} />{i.line && <span className="text-muted-foreground"> · line {i.line}</span>}<p className="text-muted-foreground text-xs">{i.recommendation}</p></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <DataSetEditor open={editor.open} onOpenChange={(o) => setEditor((e) => ({ ...e, open: o }))} initial={editor.set} onSaved={onSaved}
        onDeleted={(id) => { data.setSets((l) => l.filter((x) => x.id !== id)); data.select(SAMPLE_ID, 0); }} />
    </div>
  );
}

function SnippetGrid({ snippets }: { snippets: Snippet[] }) {
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {snippets.map((s) => (
        <div key={s.id} className="rounded-lg border p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium">{s.title}</p>
            <Button size="icon-sm" variant="ghost" aria-label={`Copy ${s.title}`} onClick={async () => { await navigator.clipboard.writeText(s.code); toast.success("Snippet copied"); }}><Copy /></Button>
          </div>
          <p className="text-muted-foreground mb-2 text-xs">{s.description}</p>
          <pre className="bg-muted overflow-x-auto rounded p-2 text-[11px] leading-relaxed">{s.code}</pre>
        </div>
      ))}
    </div>
  );
}
