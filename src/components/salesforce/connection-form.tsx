"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, PlugZap, Unplug, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { disconnectSalesforce, saveSalesforceConnection, testSalesforceConnection } from "@/lib/actions/salesforce";

export interface ConnectionSummary { myDomainUrl: string; clientId: string; agentId: string | null; folderId: string | null; orgName: string | null; lastVerifiedAt: string | null }

export function ConnectionForm({ connection, keyConfigured }: { connection: ConnectionSummary | null; keyConfigured: boolean }) {
  const router = useRouter();
  const [form, setForm] = React.useState({ myDomainUrl: connection?.myDomainUrl ?? "", clientId: connection?.clientId ?? "", clientSecret: "", agentId: connection?.agentId ?? "", folderId: connection?.folderId ?? "" });
  const [busy, setBusy] = React.useState<null | "save" | "test" | "disconnect">(null);
  const [confirm, setConfirm] = React.useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    const r = await saveSalesforceConnection(form);
    setBusy(null);
    if (r.ok) {
      toast.success(`Connected to ${r.data.orgName}`);
      setForm((f) => ({ ...f, clientSecret: "" }));
      router.refresh();
    } else toast.error(r.error);
  };
  const test = async () => {
    setBusy("test");
    const r = await testSalesforceConnection();
    setBusy(null);
    if (r.ok) toast.success(`Connection works: ${r.data.orgName}`);
    else toast.error(r.error);
    router.refresh();
  };
  const disconnect = async () => {
    setBusy("disconnect");
    const r = await disconnectSalesforce();
    setBusy(null);
    setConfirm(false);
    if (r.ok) {
      toast.success("Salesforce disconnected");
      setForm({ myDomainUrl: "", clientId: "", clientSecret: "", agentId: "", folderId: "" });
      router.refresh();
    } else toast.error(r.error);
  };

  return (
    <div className="bg-card space-y-5 rounded-xl border p-5">
      {connection ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>Connected to <strong>{connection.orgName ?? connection.myDomainUrl}</strong>{connection.lastVerifiedAt && <span className="text-muted-foreground"> · checked {new Date(connection.lastVerifiedAt).toLocaleString()}</span>}</span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={test} disabled={!!busy}>{busy === "test" ? <Loader2 className="animate-spin" /> : <RefreshCw />} Test</Button>
            <Button size="sm" variant="outline" onClick={() => setConfirm(true)} disabled={!!busy}><Unplug /> Disconnect</Button>
          </div>
        </div>
      ) : (
        <div>
          <h2 className="font-semibold">Connect your org</h2>
          <p className="text-muted-foreground text-sm">Use an External Client App (or Connected App) with the client credentials flow. Follow the steps on the right.</p>
        </div>
      )}
      {!keyConfigured && <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">The server is missing <code>INTEGRATION_SECRET_KEY</code>, which Sendable uses to encrypt your consumer secret. Add it in your hosting settings and redeploy before connecting.</p>}
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="domain">My Domain URL</Label>
          <Input id="domain" value={form.myDomainUrl} onChange={set("myDomainUrl")} placeholder="https://yourcompany.my.salesforce.com" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cid">Consumer key</Label>
          <Input id="cid" value={form.clientId} onChange={set("clientId")} required autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="secret">Consumer secret</Label>
          <Input id="secret" type="password" value={form.clientSecret} onChange={set("clientSecret")} placeholder={connection ? "Saved. Leave blank to keep it." : ""} required={!connection} autoComplete="new-password" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent">Agentforce agent ID <span className="text-muted-foreground font-normal">(optional)</span></Label>
          <Input id="agent" value={form.agentId} onChange={set("agentId")} placeholder="0Xx…" maxLength={18} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="folder">Default template folder ID <span className="text-muted-foreground font-normal">(optional)</span></Label>
          <Input id="folder" value={form.folderId} onChange={set("folderId")} placeholder="00l…" maxLength={18} />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={!!busy || !keyConfigured}>{busy === "save" ? <Loader2 className="animate-spin" /> : <PlugZap />} {connection ? "Save and re-check" : "Connect Salesforce"}</Button>
        </div>
      </form>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Salesforce?</AlertDialogTitle>
            <AlertDialogDescription>Sendable deletes the saved key and secret. Templates already in Salesforce stay there.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={disconnect}>Disconnect</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
