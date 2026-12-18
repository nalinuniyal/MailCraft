"use client";
import * as React from "react";
import { Bot, Loader2, Send, RotateCcw, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toPlainText } from "@/lib/tools/transform";
import { cn } from "@/lib/utils";

type Msg = { role: "agent" | "user"; text: string };

async function call<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/salesforce/agent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json as T;
}

/** Chat with the org's Agentforce agent through the Agent API. Optionally attaches the current email. */
export function AgentforceChat({ email, className }: { email?: { name: string; subject: string; html: string }; className?: string }) {
  const [session, setSession] = React.useState<string | null>(null);
  const [seq, setSeq] = React.useState(1);
  const [msgs, setMsgs] = React.useState<Msg[]>([]);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [attach, setAttach] = React.useState(!!email);
  const end = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  // End the Salesforce session when leaving the page.
  React.useEffect(() => () => {
    if (session) void fetch("/api/salesforce/agent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "end", sessionId: session }), keepalive: true });
  }, [session]);

  const start = async () => {
    setBusy(true);
    try {
      const r = await call<{ sessionId: string; messages: string[] }>({ action: "start" });
      setSession(r.sessionId);
      setSeq(1);
      setMsgs(r.messages.map((m) => ({ role: "agent" as const, text: m })));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const q = text.trim();
    if (!q || !session) return;
    let payload = q;
    if (attach && email) {
      const body = toPlainText(email.html).slice(0, 8000);
      payload = `${q}\n\n---\nEmail "${email.name}"\nSubject: ${email.subject || "(none)"}\nText version:\n${body}`;
    }
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setText("");
    setBusy(true);
    try {
      const r = await call<{ messages: string[] }>({ action: "message", sessionId: session, sequenceId: seq, text: payload });
      setSeq((n) => n + 1);
      setMsgs((m) => [...m, ...(r.messages.length ? r.messages : ["(The agent sent no text reply.)"]).map((t) => ({ role: "agent" as const, text: t }))]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (session) await call({ action: "end", sessionId: session }).catch(() => undefined);
    setSession(null);
    setMsgs([]);
  };

  return (
    <div className={cn("bg-card flex min-h-[420px] flex-col rounded-xl border", className)}>
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h3 className="flex items-center gap-2 font-semibold"><Bot className="size-4 text-sky-600" /> Agentforce</h3>
        {session && <Button size="sm" variant="ghost" onClick={reset}><RotateCcw /> New chat</Button>}
      </div>
      {!session ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="text-muted-foreground max-w-sm text-sm">Chat with your org&apos;s Agentforce agent. It answers with your Salesforce data and actions, under the permissions of the connection&apos;s run-as user.</p>
          <Button onClick={start} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Bot />} Start a chat</Button>
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={cn("flex gap-2", m.role === "user" && "flex-row-reverse")}>
                <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full", m.role === "agent" ? "bg-sky-500/10 text-sky-700" : "bg-primary/10 text-primary")}>{m.role === "agent" ? <Bot className="size-4" /> : <User className="size-4" />}</span>
                <p className={cn("max-w-[80%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap", m.role === "agent" ? "bg-muted" : "bg-primary text-primary-foreground")}>{m.text}</p>
              </div>
            ))}
            {busy && <p className="text-muted-foreground flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" /> Agent is thinking…</p>}
            <div ref={end} />
          </div>
          <div className="space-y-2 border-t p-3">
            {email && (
              <div className="flex items-center gap-2"><Switch id="attach" checked={attach} onCheckedChange={setAttach} /><Label htmlFor="attach" className="text-xs font-normal">Include this email&apos;s subject and text with my message</Label></div>
            )}
            <div className="flex gap-2">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Ask your agent, e.g. Which segment should get this email?" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
              <Button onClick={send} disabled={busy || !text.trim()} size="icon" aria-label="Send"><Send /></Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
