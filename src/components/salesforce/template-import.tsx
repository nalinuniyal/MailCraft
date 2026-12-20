"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { importSalesforceTemplate, listSalesforceTemplates } from "@/lib/actions/salesforce";
import type { SfTemplateSummary } from "@/lib/salesforce/client";

/** Lists Classic HTML/custom templates in the connected org and copies one into a new email. */
export function TemplateImport() {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [list, setList] = React.useState<SfTemplateSummary[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [importing, setImporting] = React.useState<string | null>(null);
  const [link, setLink] = React.useState(true);

  const load = async (term: string) => {
    setLoading(true);
    setError(null);
    const r = await listSalesforceTemplates(term);
    setLoading(false);
    if (r.ok) setList(r.data.templates);
    else setError(r.error);
  };

  const doImport = async (id: string) => {
    setImporting(id);
    const r = await importSalesforceTemplate({ templateId: id, link });
    setImporting(null);
    if (!r.ok) return void toast.error(r.error);
    toast.success(r.data.kept.length ? `Imported. Kept Salesforce fields with no tag: ${r.data.kept.join(", ")}` : "Imported from Salesforce");
    router.push(`/studio/${r.data.id}`);
  };

  return (
    <section className="bg-card space-y-4 rounded-xl border p-5" data-testid="sf-import">
      <div>
        <h2 className="font-semibold">Import templates from Salesforce</h2>
        <p className="text-muted-foreground text-sm">Copy an existing Classic email template (custom or HTML) into Sendable to edit and test it. Lightning email templates aren&apos;t listed.</p>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); load(search); }}>
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" aria-label="Search templates" maxLength={80} />
        <Button type="submit" variant="outline" disabled={loading}>{loading ? <Loader2 className="animate-spin" /> : <Search />} {list ? "Search" : "Load templates"}</Button>
      </form>
      <div className="flex items-center gap-2">
        <Switch id="sf-link" checked={link} onCheckedChange={setLink} />
        <Label htmlFor="sf-link" className="text-sm font-normal">Keep linked, so sending it back updates the original template</Label>
      </div>
      {error && <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>}
      {list && (list.length === 0 ? (
        <p className="text-muted-foreground text-sm">No templates found.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {list.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{t.name} {!t.isActive && <span className="text-muted-foreground text-xs font-normal">(inactive)</span>}</p>
                <p className="text-muted-foreground truncate text-xs">{[t.folderName ?? "Unfiled", t.type === "html" ? "HTML (letterhead)" : "Custom", t.subject].filter(Boolean).join(" · ")}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => doImport(t.id)} disabled={importing !== null}>{importing === t.id ? <Loader2 className="animate-spin" /> : <Download />} Import</Button>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
