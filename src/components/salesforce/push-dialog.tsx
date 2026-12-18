"use client";
import * as React from "react";
import { CloudUpload, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listSalesforceFolders, pushToSalesforce } from "@/lib/actions/salesforce";
import type { SfFolder } from "@/lib/salesforce/client";

const UNFILED = "__unfiled";

export function PushToSalesforceDialog(props: { open: boolean; onOpenChange: (o: boolean) => void; projectId: string; name: string; beforePush?: () => Promise<unknown> }) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>{props.open && <PushBody {...props} />}</DialogContent>
    </Dialog>
  );
}

/** Mounted fresh each time the dialog opens, so state starts clean. */
function PushBody({ onOpenChange, projectId, name, beforePush }: { onOpenChange: (o: boolean) => void; projectId: string; name: string; beforePush?: () => Promise<unknown> }) {
  const [folders, setFolders] = React.useState<SfFolder[] | null>(null);
  const [folder, setFolder] = React.useState(UNFILED);
  const [title, setTitle] = React.useState(name.slice(0, 80));
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState<{ url: string; created: boolean } | null>(null);

  React.useEffect(() => {
    let live = true;
    listSalesforceFolders().then((r) => {
      if (!live) return;
      if (r.ok) {
        setFolders(r.data.folders);
        if (r.data.defaultFolderId) setFolder(r.data.defaultFolderId);
      } else setError(r.error);
    });
    return () => { live = false; };
  }, []);

  const push = async () => {
    setBusy(true);
    setError(null);
    await beforePush?.();
    const r = await pushToSalesforce({ projectId, name: title, folderId: folder === UNFILED ? undefined : folder });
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
          <DialogDescription>Saves this email as a Classic email template (custom HTML) in your connected org. Sending it again updates the same template.</DialogDescription>
        </DialogHeader>
        {error && <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error} <a href="/salesforce" className="underline">Salesforce settings</a></p>}
        {done ? (
          <div className="space-y-3 text-sm">
            <p>{done.created ? "Created" : "Updated"} the template. You can use it in Flows, email alerts, list emails and Agentforce actions.</p>
            <Button asChild variant="outline"><a href={done.url} target="_blank" rel="noreferrer"><ExternalLink /> Open in Salesforce</a></Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sf-name">Template name</Label>
              <Input id="sf-name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
            </div>
            <div className="space-y-1.5">
              <Label>Folder</Label>
              <Select value={folder} onValueChange={setFolder} disabled={!folders}>
                <SelectTrigger className="w-full"><SelectValue placeholder={folders ? "Choose a folder" : "Loading folders…"} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNFILED}>Unfiled public email templates</SelectItem>
                  {folders?.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{done ? "Close" : "Cancel"}</Button>
          {!done && <Button onClick={push} disabled={busy || !title.trim()}>{busy ? <Loader2 className="animate-spin" /> : <CloudUpload />} Send to Salesforce</Button>}
        </DialogFooter>
    </>
  );
}
