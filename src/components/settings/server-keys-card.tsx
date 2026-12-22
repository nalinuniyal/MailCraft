"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteServerKey, saveServerKey } from "@/lib/actions/server-keys";
import { SERVER_KEY_FIELDS, type ServerKeyField } from "@/lib/server-keys/fields";

export type ServerKeyState = Record<string, { status: "hosting" | "app" | null; value?: string }>;

const GROUPS = [
  { id: "ai", title: "AI", text: "Used for every AI feature. Add at least one; the others are backups when one is busy." },
  { id: "mail", title: "Workspace test sending", text: "The mail account used for test sends when someone hasn't added their own under Test sending." },
] as const;

/** Admin-only: keys and settings saved in the app, so nobody has to edit the hosting settings. */
export function ServerKeysCard({ state }: { state: ServerKeyState }) {
  return (
    <section id="server-keys" className="bg-card scroll-mt-20 space-y-5 rounded-xl border p-6" data-testid="server-keys-card">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="text-primary size-4" /> Server keys</h2>
        <p className="text-muted-foreground text-sm">Only admins see this. Secrets are encrypted on the server before they are stored and are never shown again. People using the app never see which service is used. A value set in the hosting settings takes priority.</p>
      </div>
      {GROUPS.map((g) => (
        <div key={g.id} className="space-y-1">
          <h3 className="text-sm font-medium">{g.title}</h3>
          <p className="text-muted-foreground text-xs">{g.text}</p>
          <div className="divide-y">
            {SERVER_KEY_FIELDS.filter((f) => f.group === g.id).map((f) => <KeyRow key={f.name} field={f} state={state[f.name] ?? { status: null }} />)}
          </div>
        </div>
      ))}
    </section>
  );
}

function KeyRow({ field, state }: { field: ServerKeyField; state: ServerKeyState[string] }) {
  const router = useRouter();
  const [value, setValue] = React.useState("");
  const [pending, start] = React.useTransition();
  const id = `key-${field.name}`;
  const { status } = state;
  const save = () => start(async () => {
    const r = await saveServerKey(field.name, value);
    if (!r.ok) return void toast.error(r.error);
    setValue("");
    toast.success(`${field.label} saved`);
    router.refresh();
  });
  const remove = () => start(async () => {
    const r = await deleteServerKey(field.name);
    if (!r.ok) return void toast.error(r.error);
    toast.success(`${field.label} removed`);
    router.refresh();
  });
  const placeholder = status === "app"
    ? field.secret ? "Saved. Paste a new one to replace it" : `Saved: ${state.value ?? ""}`
    : field.placeholder ?? "Paste the key";
  return (
    <div className="space-y-2 py-3 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{field.label}</Label>
        <span className="text-muted-foreground text-xs" data-testid={`key-status-${field.name}`}>
          {status === "hosting" ? "Set in hosting settings" : status === "app" ? "Saved here" : "Not set"}
        </span>
      </div>
      {status !== "hosting" && (
        <div className="flex gap-2">
          <Input id={id} type={field.secret ? "password" : "text"} autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && value.trim().length >= field.min) save(); }} placeholder={placeholder} className="min-w-0" />
          <Button onClick={save} disabled={pending || value.trim().length < field.min}>{pending && <Loader2 className="animate-spin" />} Save</Button>
          {status === "app" && <Button variant="outline" onClick={remove} disabled={pending}>Remove</Button>}
        </div>
      )}
      <p className="text-muted-foreground text-xs">{field.hint}</p>
    </div>
  );
}
