"use client";
import * as React from "react";
import { Download, FileUp, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteDataSet, saveDataSet, type DataSet } from "@/lib/actions/data-sets";
import { parseCsv, toCsv } from "@/lib/personalize/csv";
import { downloadText } from "@/lib/download";

type Draft = { id?: string; name: string; columns: string[]; rows: Record<string, string>[] };

const STARTER: Draft = {
  name: "Subscribers",
  columns: ["SubscriberKey", "EmailAddress", "FirstName", "LastName"],
  rows: [{ SubscriberKey: "1001", EmailAddress: "alex@example.com", FirstName: "Alex", LastName: "Morgan" }],
};

/** Create or edit a test data table: type in the grid, or import a CSV export from your platform. */
export function DataSetEditor({ open, onOpenChange, initial, onSaved, onDeleted }: { open: boolean; onOpenChange: (o: boolean) => void; initial: DataSet | null; onSaved: (s: DataSet) => void; onDeleted?: (id: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl">{open && <Body initial={initial} onClose={() => onOpenChange(false)} onSaved={onSaved} onDeleted={onDeleted} />}</DialogContent>
    </Dialog>
  );
}

function Body({ initial, onClose, onSaved, onDeleted }: { initial: DataSet | null; onClose: () => void; onSaved: (s: DataSet) => void; onDeleted?: (id: string) => void }) {
  const [d, setD] = React.useState<Draft>(() => (initial ? { id: initial.id, name: initial.name, columns: [...initial.columns], rows: initial.rows.map((r) => ({ ...r })) } : structuredClone(STARTER)));
  const [paste, setPaste] = React.useState("");
  const [busy, setBusy] = React.useState<null | "save" | "delete">(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const setCell = (ri: number, col: string, v: string) => setD((x) => ({ ...x, rows: x.rows.map((r, i) => (i === ri ? { ...r, [col]: v } : r)) }));
  const renameCol = (ci: number, name: string) => setD((x) => {
    const old = x.columns[ci];
    return { ...x, columns: x.columns.map((c, i) => (i === ci ? name : c)), rows: x.rows.map((r) => { const { [old]: v, ...rest } = r; return { ...rest, [name]: v ?? "" }; }) };
  });
  const addCol = () => setD((x) => {
    let n = x.columns.length + 1, name = `Column${n}`;
    while (x.columns.includes(name)) name = `Column${++n}`;
    return { ...x, columns: [...x.columns, name] };
  });
  const removeCol = (ci: number) => setD((x) => ({ ...x, columns: x.columns.filter((_, i) => i !== ci), rows: x.rows.map((r) => { const { [x.columns[ci]]: _drop, ...rest } = r; void _drop; return rest; }) }));
  const addRow = () => setD((x) => ({ ...x, rows: [...x.rows, Object.fromEntries(x.columns.map((c) => [c, ""]))] }));
  const removeRow = (ri: number) => setD((x) => ({ ...x, rows: x.rows.filter((_, i) => i !== ri) }));

  const importText = (text: string, source: string) => {
    const { columns, rows } = parseCsv(text);
    if (!columns.length) return void toast.error("No columns found. The first line should hold the column names.");
    if (rows.length > 2000) toast.warning(`Kept the first 2,000 of ${rows.length} rows.`);
    setD((x) => ({ ...x, columns: columns.slice(0, 60), rows: rows.slice(0, 2000) }));
    toast.success(`Imported ${Math.min(rows.length, 2000)} rows and ${Math.min(columns.length, 60)} columns from ${source}`);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return void toast.error("That file is over 5 MB. Export a sample of rows instead.");
    importText(await f.text(), f.name);
    if (!initial && d.name === STARTER.name) setD((x) => ({ ...x, name: f.name.replace(/\.[^.]+$/, "").slice(0, 80) }));
  };

  const save = async () => {
    setBusy("save");
    const r = await saveDataSet({ id: d.id, name: d.name, columns: d.columns.map((c) => c.trim()), rows: d.rows });
    setBusy(null);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Test data saved");
    onSaved(r.data.set);
    onClose();
  };

  const remove = async () => {
    if (!d.id) return;
    setBusy("delete");
    const r = await deleteDataSet(d.id);
    setBusy(null);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Table deleted");
    onDeleted?.(d.id);
    onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{initial ? "Edit test data" : "New test data table"}</DialogTitle>
        <DialogDescription>Rows of subscriber data to preview personalised emails with. Use the same column names as your sending platform (for example your data extension fields). The table name is what AMPscript Lookup() uses.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="grid gap-1.5"><Label htmlFor="ds-name">Table name</Label><Input id="ds-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={80} /></div>
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" className="sr-only" onChange={onFile} aria-label="Import a CSV file" data-testid="ds-file" />
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}><FileUp /> Import CSV</Button>
          <Button variant="ghost" size="sm" onClick={() => downloadText(`${d.name || "test-data"}.csv`, toCsv(d.columns, d.rows), "text/csv")}><Download /> Export</Button>
        </div>
      </div>
      <details className="rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Or paste rows from a spreadsheet</summary>
        <div className="mt-2 grid gap-2">
          <Textarea value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"EmailAddress,FirstName,Tier\nalex@example.com,Alex,Gold"} className="h-28 font-mono text-xs [field-sizing:fixed]" aria-label="Paste CSV" />
          <Button size="sm" variant="outline" className="justify-self-start" disabled={!paste.trim()} onClick={() => { importText(paste, "pasted text"); setPaste(""); }}>Use pasted rows</Button>
        </div>
      </details>
      <div className="max-h-[50vh] overflow-auto rounded-lg border" data-testid="ds-grid">
        <table className="w-max min-w-full border-collapse text-xs">
          <thead className="bg-muted/60 sticky top-0 z-10">
            <tr>
              <th className="w-8 border-b p-1" />
              {d.columns.map((c, ci) => (
                <th key={ci} className="border-b border-l p-1 font-normal">
                  <div className="flex items-center gap-0.5">
                    <Input value={c} onChange={(e) => renameCol(ci, e.target.value)} className="h-7 min-w-28 font-mono text-xs font-semibold" aria-label={`Column ${ci + 1} name`} />
                    <Button size="icon-xs" variant="ghost" aria-label={`Remove column ${c}`} onClick={() => removeCol(ci)} disabled={d.columns.length <= 1}><X /></Button>
                  </div>
                </th>
              ))}
              <th className="border-b border-l p-1"><Button size="xs" variant="ghost" onClick={addCol} disabled={d.columns.length >= 60}><Plus /> Column</Button></th>
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r, ri) => (
              <tr key={ri} className="hover:bg-muted/30">
                <td className="text-muted-foreground border-b px-1 text-center tabular-nums">{ri + 1}</td>
                {d.columns.map((c, ci) => (
                  <td key={ci} className="border-b border-l p-0.5">
                    <input value={r[c] ?? ""} onChange={(e) => setCell(ri, c, e.target.value)} className="focus:bg-background focus:ring-ring/40 h-7 w-full min-w-28 rounded bg-transparent px-1.5 outline-none focus:ring-2" aria-label={`${c}, row ${ri + 1}`} />
                  </td>
                ))}
                <td className="border-b border-l p-0.5 text-center"><Button size="icon-xs" variant="ghost" aria-label={`Remove row ${ri + 1}`} onClick={() => removeRow(ri)}><Trash2 /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="outline" onClick={addRow} disabled={d.rows.length >= 2000}><Plus /> Add row</Button>
        <span className="text-muted-foreground text-xs">{d.rows.length} rows · {d.columns.length} columns</span>
      </div>
      <DialogFooter className="sm:justify-between">
        {d.id ? <Button variant="ghost" className="text-destructive" onClick={remove} disabled={busy !== null}>{busy === "delete" ? <Loader2 className="animate-spin" /> : <Trash2 />} Delete table</Button> : <span />}
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy !== null || !d.name.trim()} data-testid="ds-save">{busy === "save" && <Loader2 className="animate-spin" />} Save table</Button>
        </div>
      </DialogFooter>
    </>
  );
}
