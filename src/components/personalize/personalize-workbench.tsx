"use client";
import * as React from "react";
import { Copy, Loader2, Plus, Trash2, Braces, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PreviewFrame } from "@/components/preview/email-preview";
import { buildPreviewDocument } from "@/lib/rendering/preview";
import { DEFAULT_SAMPLE_DATA, findMergeTags, lintMergeTags, renderMergePreview } from "@/lib/personalize/merge-tags";
import { PERSONALIZATION_SNIPPETS } from "@/lib/personalize/snippets";
import { getProjectHtml } from "@/lib/actions/projects";
import { SeverityBadge } from "@/components/analysis/severity";

const SAMPLE = `<p>Hi {{ first_name | default: "there" }},</p>
<p>Thanks for shopping with {{ company }}. Your order ships to {{ city }}.</p>
<p><a href="{{ unsubscribe_url }}">Unsubscribe</a></p>`;

type Row = { key: string; value: string };

export function PersonalizeWorkbench({ projects }: { projects: { id: string; name: string }[] }) {
  const [source, setSource] = React.useState(SAMPLE);
  const [projectId, setProjectId] = React.useState<string>("sample");
  const [loading, setLoading] = React.useState(false);
  const [rows, setRows] = React.useState<Row[]>(() => Object.entries(DEFAULT_SAMPLE_DATA).filter(([k]) => k === k.toLowerCase()).map(([key, value]) => ({ key, value })));
  const [profile, setProfile] = React.useState<"full" | "empty">("full");

  const tags = React.useMemo(() => findMergeTags(source), [source]);
  // Every tag the email uses gets a row, even before the user types a value for it.
  const allRows = React.useMemo(() => {
    const have = new Set(rows.map((r) => r.key.toLowerCase()));
    const missing = [...new Set(tags.map((t) => t.name))].filter((n) => !have.has(n.toLowerCase()));
    return [...rows, ...missing.map((key) => ({ key, value: "" }))];
  }, [rows, tags]);
  const data = React.useMemo(() => (profile === "empty" ? {} : Object.fromEntries(allRows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), r.value]))), [allRows, profile]);
  const lint = React.useMemo(() => lintMergeTags(source), [source]);
  const merged = React.useMemo(() => renderMergePreview(source, data), [source, data]);
  const doc = React.useMemo(() => buildPreviewDocument(merged.html, { client: "none", dark: false, blockRemoteImages: false }).doc, [merged.html]);

  const load = async (id: string) => {
    setProjectId(id);
    if (id === "sample") return setSource(SAMPLE);
    setLoading(true);
    const r = await getProjectHtml(id);
    setLoading(false);
    if (r.ok) setSource(r.data.html);
    else toast.error(r.error);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="bg-card space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={projectId} onValueChange={load}>
              <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sample">Sample snippet</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {loading && <Loader2 className="size-4 animate-spin" />}
            <span className="text-muted-foreground ml-auto text-xs">{tags.length} merge tags · {merged.logicTags} logic tags</span>
          </div>
          <Textarea value={source} onChange={(e) => setSource(e.target.value)} className="h-56 font-mono text-xs" aria-label="Email HTML" />
          <p className="text-muted-foreground text-xs">Edits here are for trying things out and aren&apos;t saved. Supported: <code>{"{{ name }}"}</code>, <code>{'{{ name | default: "x" }}'}</code>, <code>{"*|NAME|*"}</code> and Liquid/Handlebars logic tags (shown, not run).</p>
        </div>

        <div className="bg-card rounded-xl border p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Sample subscriber</h3>
            <div className="bg-muted inline-flex rounded-lg p-0.5 text-xs">
              {(["full", "empty"] as const).map((p) => (
                <button key={p} type="button" onClick={() => setProfile(p)} className={`rounded-md px-2.5 py-1 font-medium ${profile === p ? "bg-background shadow-sm" : "text-muted-foreground"}`}>{p === "full" ? "With data" : "Empty fields"}</button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            {allRows.map((r, i) => (
              <div key={i} className="flex gap-2">
                <Input value={r.key} onChange={(e) => setRows(allRows.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} placeholder="field" className="w-40 font-mono text-xs" disabled={profile === "empty"} />
                <Input value={r.value} onChange={(e) => setRows(allRows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} placeholder="value" data-testid={`sample-${r.key}`} disabled={profile === "empty"} />
                <Button size="icon" variant="ghost" aria-label="Remove field" onClick={() => setRows(allRows.filter((_, j) => j !== i))} disabled={profile === "empty"}><Trash2 /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => setRows([...allRows, { key: "", value: "" }])} disabled={profile === "empty"}><Plus /> Add field</Button>
          </div>
        </div>

        <div className="bg-card rounded-xl border p-4">
          <h3 className="mb-3 font-semibold">Snippets</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {PERSONALIZATION_SNIPPETS.map((s) => (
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
        </div>
      </div>

      <div className="space-y-4">
        <div className="bg-card rounded-xl border p-4">
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><Braces className="text-primary size-4" /> What the subscriber sees</h3>
          <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
            {merged.filled.map((n) => <Badge key={`f-${n}`} variant="outline" className="border-emerald-500/40">{n}: filled</Badge>)}
            {merged.usedFallback.map((n) => <Badge key={`d-${n}`} variant="outline" className="border-sky-500/40">{n}: fallback used</Badge>)}
            {merged.missing.map((n) => <Badge key={`m-${n}`} variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400">{n}: blank, no fallback</Badge>)}
          </div>
          <div className="h-[460px] overflow-hidden rounded-lg border bg-white">
            <PreviewFrame doc={doc} width="100%" title="Personalized preview" />
          </div>
        </div>
        <div className="bg-card rounded-xl border p-4">
          <h3 className="mb-2 font-semibold">Merge tag checks</h3>
          {lint.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-4" /> No problems found.</p>
          ) : (
            <ul className="space-y-2">
              {lint.map((i, n) => (
                <li key={n} className="flex gap-2 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div><span className="font-medium">{i.title}</span> <SeverityBadge severity={i.severity} />{i.line && <span className="text-muted-foreground"> · line {i.line}</span>}<p className="text-muted-foreground text-xs">{i.recommendation}</p></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
