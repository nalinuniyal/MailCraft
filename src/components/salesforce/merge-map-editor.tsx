"use client";
import * as React from "react";
import { Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveMergeMap } from "@/lib/actions/salesforce";
import { DEFAULT_MERGE_MAP, isValidMapping, type MergeMapping } from "@/lib/salesforce/merge";

/** Edits how generic merge tags turn into Salesforce merge fields when an email is sent to Salesforce. */
export function MergeMapEditor({ initial, needsUpgrade }: { initial: MergeMapping[]; needsUpgrade: boolean }) {
  const [rows, setRows] = React.useState<MergeMapping[]>(initial);
  const [saved, setSaved] = React.useState(JSON.stringify(initial));
  const [busy, setBusy] = React.useState(false);
  const dirty = JSON.stringify(rows) !== saved;
  const update = (i: number, patch: Partial<MergeMapping>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  const save = async () => {
    setBusy(true);
    const r = await saveMergeMap(rows.filter((x) => x.tag.trim()));
    setBusy(false);
    if (r.ok) {
      setRows(r.data.map);
      setSaved(JSON.stringify(r.data.map));
      toast.success("Merge field mapping saved");
    } else toast.error(r.error);
  };

  return (
    <section className="bg-card space-y-4 rounded-xl border p-5" data-testid="merge-map">
      <div>
        <h2 className="font-semibold">Merge fields</h2>
        <p className="text-muted-foreground text-sm">When you send an email to Salesforce, these tags become Salesforce merge fields. A tag with no field is sent as typed. Imports convert the other way.</p>
      </div>
      {needsUpgrade && <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">The defaults below are used. To save your own mapping, run <code>supabase/upgrade.sql</code> in the Supabase SQL Editor.</p>}
      <div className="grid gap-2">
        <div className="text-muted-foreground grid grid-cols-[1fr_1fr_auto] gap-2 text-xs font-medium"><span>Sendable tag</span><span>Salesforce field</span><span className="w-9" /></div>
        {rows.map((row, i) => {
          const bad = row.tag.trim() !== "" && !isValidMapping({ tag: row.tag.trim(), field: row.field.trim() });
          return (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
              <Input value={row.tag} onChange={(e) => update(i, { tag: e.target.value })} placeholder="first_name" aria-label="Sendable tag" className="font-mono text-xs" aria-invalid={bad} />
              <Input value={row.field} onChange={(e) => update(i, { field: e.target.value })} placeholder="Contact.FirstName" aria-label="Salesforce field" className="font-mono text-xs" aria-invalid={bad} />
              <Button variant="ghost" size="icon" onClick={() => setRows((r) => r.filter((_, j) => j !== i))} aria-label="Remove row"><Trash2 /></Button>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setRows((r) => [...r, { tag: "", field: "" }])} disabled={rows.length >= 100}><Plus /> Add row</Button>
        <Button variant="ghost" size="sm" onClick={() => setRows(DEFAULT_MERGE_MAP)}><RotateCcw /> Reset to defaults</Button>
        <Button size="sm" className="ml-auto" onClick={save} disabled={!dirty || busy || needsUpgrade}>{busy && <Loader2 className="animate-spin" />} Save mapping</Button>
      </div>
    </section>
  );
}
