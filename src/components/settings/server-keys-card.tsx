"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteServerKey, saveServerKey } from "@/lib/actions/server-keys";
import { SERVER_KEY_FIELDS } from "@/lib/server-keys/fields";

export type ServerKeyState = Record<string, "hosting" | "app" | null>;

/** Admin-only: AI keys saved in the app, so nobody has to edit the hosting settings. */
export function ServerKeysCard({ state }: { state: ServerKeyState }) {
  return (
    <section id="server-keys" className="bg-card scroll-mt-20 space-y-4 rounded-xl border p-6" data-testid="server-keys-card">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="text-primary size-4" /> Server keys</h2>
        <p className="text-muted-foreground text-sm">Only admins see this. Keys are encrypted on the server before they are stored and are never shown again. People using the app never see which service is used. A key set in the hosting settings takes priority.</p>
      </div>
      <div className="divide-y">
        {SERVER_KEY_FIELDS.map((f) => <KeyRow key={f.name} name={f.name} label={f.label} hint={f.hint} status={state[f.name] ?? null} />)}
      </div>
    </section>
  );
}

function KeyRow({ name, label, hint, status }: { name: string; label: string; hint: string; status: "hosting" | "app" | null }) {
  const router = useRouter();
  const [value, setValue] = React.useState("");
  const [pending, start] = React.useTransition();
  const id = `key-${name}`;
  const save = () => start(async () => {
    const r = await saveServerKey(name, value);
    if (!r.ok) return void toast.error(r.error);
    setValue("");
    toast.success(`${label} saved`);
    router.refresh();
  });
  const remove = () => start(async () => {
    const r = await deleteServerKey(name);
    if (!r.ok) return void toast.error(r.error);
    toast.success(`${label} removed`);
    router.refresh();
  });
  return (
    <div className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-muted-foreground text-xs" data-testid={`key-status-${name}`}>
          {status === "hosting" ? "Set in hosting settings" : status === "app" ? "Saved here" : "Not set"}
        </span>
      </div>
      {status !== "hosting" && (
        <div className="flex gap-2">
          <Input id={id} type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} placeholder={status === "app" ? "Paste a new key to replace it" : "Paste the key"} className="min-w-0" />
          <Button onClick={save} disabled={pending || value.trim().length < 20}>{pending && <Loader2 className="animate-spin" />} Save</Button>
          {status === "app" && <Button variant="outline" onClick={remove} disabled={pending}>Remove</Button>}
        </div>
      )}
      <p className="text-muted-foreground text-xs">{hint}</p>
    </div>
  );
}
