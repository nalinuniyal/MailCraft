"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Frame, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteFigmaToken, saveFigmaToken } from "@/lib/actions/figma";

/** Personal Figma token, so a Figma link can be turned into an email (New email → Design). */
export function FigmaCard({ connectedAs, tableMissing }: { connectedAs: string | null; tableMissing: boolean }) {
  const router = useRouter();
  const [token, setToken] = React.useState("");
  const [pending, start] = React.useTransition();
  const save = () => start(async () => {
    const r = await saveFigmaToken(token);
    if (!r.ok) return void toast.error(r.error);
    setToken("");
    toast.success(r.data.user ? `Figma connected as ${r.data.user}` : "Figma token saved. It is checked when you load your first frame.");
    router.refresh();
  });
  const remove = () => start(async () => {
    const r = await deleteFigmaToken();
    if (!r.ok) return void toast.error(r.error);
    toast.success("Figma disconnected");
    router.refresh();
  });
  return (
    <section id="figma" className="bg-card scroll-mt-20 space-y-4 rounded-xl border p-6" data-testid="figma-card">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><Frame className="text-primary size-4" /> Figma</h2>
        <p className="text-muted-foreground text-sm">Paste a Figma frame link in New email → Design and Sendable turns it into email code. Uses your own read-only access token, stored encrypted. Only you can use it.</p>
      </div>
      {tableMissing ? (
        <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">Run <code>supabase/upgrade.sql</code> in the Supabase SQL Editor to connect Figma.</p>
      ) : connectedAs ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>Connected as <strong>{connectedAs}</strong></span>
          <Button variant="outline" size="sm" onClick={remove} disabled={pending}>Disconnect</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="figma-token">Personal access token</Label>
          <div className="flex gap-2">
            <Input id="figma-token" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="figd_…" className="min-w-0" />
            <Button onClick={save} disabled={pending || token.trim().length < 20}>{pending && <Loader2 className="animate-spin" />} Connect</Button>
          </div>
          <p className="text-muted-foreground text-xs">In Figma: your avatar → Settings → Security → Personal access tokens → Generate new token. Give it <strong>File content: Read only</strong>, then paste it here. No Figma link? Export the frame as PNG and upload it instead.</p>
        </div>
      )}
    </section>
  );
}
