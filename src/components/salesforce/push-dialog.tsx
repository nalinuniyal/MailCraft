"use client";
import * as React from "react";
import { CloudUpload, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getPushDefaults, pushToSalesforce, type PushResult } from "@/lib/actions/salesforce";
import type { SfFolder } from "@/lib/salesforce/client";
import { toSalesforceMergeFields, type MergeMapping } from "@/lib/salesforce/merge";

const UNFILED = "__unfiled";

export function PushToSalesforceDialog(props: { open: boolean; onOpenChange: (o: boolean) => void; projectId: string; name: string; beforePush?: () => Promise<unknown> }) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">{props.open && <PushBody {...props} />}</DialogContent>
    </Dialog>
  );
}

interface Defaults { folders: SfFolder[]; linkedTemplateId: string | null; map: MergeMapping[]; html: string }

/** Mounted fresh each time the dialog opens, so state starts clean. */
function PushBody({ onOpenChange, projectId, name, beforePush }: { onOpenChange: (o: boolean) => void; projectId: string; name: string; beforePush?: () => Promise<unknown> }) {
  const [defaults, setDefaults] = React.useState<Defaults | null>(null);
  const [folder, setFolder] = React.useState(UNFILED);
  const [title, setTitle] = React.useState(name.slice(0, 80));
  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [apiName, setApiName] = React.useState("");
  const [active, setActive] = React.useState(true);
  const [mapTags, setMapTags] = React.useState(true);
  const [asNew, setAsNew] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState<PushResult | null>(null);

  const beforeRef = React.useRef(beforePush);
  React.useEffect(() => {
    beforeRef.current = beforePush;
  }, [beforePush]);

  React.useEffect(() => {
    let live = true;
    // Save first so the defaults and the preview use the latest HTML.
    Promise.resolve(beforeRef.current?.()).then(() => getPushDefaults(projectId)).then((r) => {
      if (!live) return;
      if (r.ok) {
        setDefaults(r.data);
        setSubject(r.data.subject.slice(0, 255));
        setDescription(r.data.description.slice(0, 1000));
        if (r.data.defaultFolderId) setFolder(r.data.defaultFolderId);
      } else setError(r.error);
    });
    return () => { live = false; };
  }, [projectId]);

  const preview = React.useMemo(() => (defaults && mapTags ? toSalesforceMergeFields(defaults.html + "\n" + subject, defaults.map) : null), [defaults, mapTags, subject]);
  const creating = !defaults?.linkedTemplateId || asNew;

  const push = async () => {
    setBusy(true);
    setError(null);
    await beforePush?.();
    const r = await pushToSalesforce({
      projectId, name: title, folderId: folder === UNFILED ? undefined : folder, subject, description, isActive: active,
      developerName: creating && apiName ? apiName : undefined, mapMergeTags: mapTags, asNew,
    });
    setBusy(false);
    if (r.ok) {
      setDone(r.data);
      toast.success(r.data.created ? "Email template created in Salesforce" : "Email template updated in Salesforce");
    } else setError(r.error);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><CloudUpload className="size-5 text-sky-600" /> Send to Salesforce</DialogTitle>
        <DialogDescription>Saves this email as a Classic email template (custom HTML) in your connected org. {defaults?.linkedTemplateId && !asNew ? "It was sent before, so this updates the same template." : "This creates a new template."}</DialogDescription>
      </DialogHeader>
      {error && <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error} <a href="/salesforce" className="underline">Salesforce settings</a></p>}
      {done ? (
        <div className="space-y-3 text-sm">
          <p>{done.created ? "Created" : "Updated"} the template. You can use it in Flows, email alerts, list emails and Agentforce actions.</p>
          {done.mapped.length > 0 && <p className="text-muted-foreground">Merge tags converted: {done.mapped.map((m) => `${m.tag} → {!${m.field}}`).join(", ")}.</p>}
          {done.unmapped.length > 0 && <p className="text-amber-700 dark:text-amber-400">Left as they were (no Salesforce field mapped): {done.unmapped.join(", ")}.</p>}
          <Button asChild variant="outline"><a href={done.url} target="_blank" rel="noreferrer"><ExternalLink /> Open in Salesforce</a></Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sf-name">Template name</Label>
              <Input id="sf-name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
            </div>
            <div className="space-y-1.5">
              <Label>Folder</Label>
              <Select value={folder} onValueChange={setFolder} disabled={!defaults}>
                <SelectTrigger className="w-full"><SelectValue placeholder={defaults ? "Choose a folder" : "Loading folders…"} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNFILED}>Unfiled public email templates</SelectItem>
                  {defaults?.folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sf-subject">Subject</Label>
            <Input id="sf-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={255} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sf-desc">Description <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Textarea id="sf-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={2} />
          </div>
          {creating && (
            <div className="space-y-1.5">
              <Label htmlFor="sf-api">API name <span className="text-muted-foreground font-normal">(optional, made from the name if empty)</span></Label>
              <Input id="sf-api" value={apiName} onChange={(e) => setApiName(e.target.value.replace(/[^A-Za-z0-9_]/g, "_"))} maxLength={80} placeholder="Spring_Newsletter" />
            </div>
          )}
          <div className="space-y-3 rounded-lg border p-3">
            <SwitchRow id="sf-active" label="Available for use" hint="Inactive templates can't be picked in Salesforce." checked={active} onChange={setActive} />
            <SwitchRow id="sf-map" label="Convert merge tags to Salesforce fields" hint="For example {{ first_name }} becomes {!Contact.FirstName}. Edit the mapping on the Salesforce page." checked={mapTags} onChange={setMapTags} />
            {defaults?.linkedTemplateId && <SwitchRow id="sf-new" label="Send as a new template" hint="Keeps the template you sent before and creates another one." checked={asNew} onChange={setAsNew} />}
          </div>
          {preview && (preview.mapped.length > 0 || preview.unmapped.length > 0) && (
            <div className="space-y-1 text-xs">
              {preview.mapped.length > 0 && <p className="text-muted-foreground">Will convert: {preview.mapped.map((m) => `${m.tag} → {!${m.field}}`).join(", ")}</p>}
              {preview.unmapped.length > 0 && <p className="text-amber-700 dark:text-amber-400">No field mapped, sent as typed: {preview.unmapped.join(", ")}</p>}
              {preview.droppedFallbacks.length > 0 && <p className="text-muted-foreground">Fallback text (default: &quot;…&quot;) is removed for {preview.droppedFallbacks.join(", ")}, because Classic merge fields have no default value.</p>}
            </div>
          )}
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)}>{done ? "Close" : "Cancel"}</Button>
        {!done && <Button onClick={push} disabled={busy || !title.trim() || !defaults}>{busy ? <Loader2 className="animate-spin" /> : <CloudUpload />} {creating ? "Create template" : "Update template"}</Button>}
      </DialogFooter>
    </>
  );
}

function SwitchRow({ id, label, hint, checked, onChange }: { id: string; label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <Label htmlFor={id} className="text-sm">{label}</Label>
        <p className="text-muted-foreground text-xs">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
