"use client";
import * as React from "react";
import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";

export type UsageRow = { day: string; provider: string; requests: number; failed: number; input_tokens: number; output_tokens: number; users: number };

const NAMES: Record<string, string> = { gemini: "Google AI", groq: "Groq", xai: "xAI", cerebras: "Cerebras", anthropic: "Anthropic" };
const COLORS = ["bg-primary", "bg-sky-500", "bg-amber-500", "bg-emerald-500", "bg-violet-500"];
const fmt = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const RANGES = [{ days: 1, label: "Today" }, { days: 7, label: "7 days" }, { days: 30, label: "30 days" }] as const;

function utcDay(offset: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
}

/** Admin-only view of AI requests and tokens, from the server's own usage log. */
export function AiUsageCard({ rows, tableMissing }: { rows: UsageRow[]; tableMissing: boolean }) {
  const [days, setDays] = React.useState<number>(7);
  const from = utcDay(days - 1);
  const inRange = rows.filter((r) => r.day >= from);
  const providers = [...new Set(rows.map((r) => r.provider))].sort();
  const color = (p: string) => COLORS[providers.indexOf(p) % COLORS.length];

  const totals = inRange.reduce((t, r) => ({ requests: t.requests + Number(r.requests), failed: t.failed + Number(r.failed), input: t.input + Number(r.input_tokens), output: t.output + Number(r.output_tokens) }), { requests: 0, failed: 0, input: 0, output: 0 });
  const byProvider = providers.map((p) => {
    const rs = inRange.filter((r) => r.provider === p);
    return { p, requests: rs.reduce((n, r) => n + Number(r.requests), 0), failed: rs.reduce((n, r) => n + Number(r.failed), 0), input: rs.reduce((n, r) => n + Number(r.input_tokens), 0), output: rs.reduce((n, r) => n + Number(r.output_tokens), 0) };
  }).filter((x) => x.requests > 0);

  const chartDays = Array.from({ length: Math.max(days, 7) }, (_, i) => utcDay(Math.max(days, 7) - 1 - i));
  const perDay = chartDays.map((d) => {
    const rs = rows.filter((r) => r.day === d);
    return { d, parts: providers.map((p) => ({ p, tokens: rs.filter((r) => r.provider === p).reduce((n, r) => n + Number(r.input_tokens) + Number(r.output_tokens), 0) })), total: rs.reduce((n, r) => n + Number(r.input_tokens) + Number(r.output_tokens), 0) };
  });
  const max = Math.max(1, ...perDay.map((x) => x.total));

  return (
    <section id="ai-usage" className="bg-card scroll-mt-20 space-y-4 rounded-xl border p-6" data-testid="ai-usage-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><Activity className="text-primary size-4" /> AI usage</h2>
          <p className="text-muted-foreground text-sm">Requests and tokens sent from this workspace, counted by Sendable. Only admins see this. Your provider&apos;s dashboard is the final word on billing and limits.</p>
        </div>
        <div className="bg-muted inline-flex rounded-lg p-0.5" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <button key={r.days} type="button" onClick={() => setDays(r.days)} className={cn("rounded-md px-2.5 py-1 text-xs font-medium", days === r.days ? "bg-background shadow-sm" : "text-muted-foreground")}>{r.label}</button>
          ))}
        </div>
      </div>
      {tableMissing ? (
        <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">Run <code>supabase/upgrade.sql</code> in the Supabase SQL Editor to start counting AI usage.</p>
      ) : (
        <>
          <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Requests" value={totals.requests} />
            <Stat label="Tokens in" value={totals.input} />
            <Stat label="Tokens out" value={totals.output} />
            <Stat label="Failed" value={totals.failed} hint={totals.failed ? "Mostly busy or rate limited" : undefined} />
          </div>
          <div>
            <div className="flex h-28 items-end gap-1" aria-label="Tokens per day">
              {perDay.map((x) => (
                <div key={x.d} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${x.d}: ${x.total.toLocaleString()} tokens`}>
                  <div className="flex flex-col-reverse overflow-hidden rounded-t transition-all duration-500" style={{ height: `${(x.total / max) * 100}%`, minHeight: x.total ? 2 : 0 }}>
                    {x.parts.filter((p) => p.tokens).map((p) => <div key={p.p} className={color(p.p)} style={{ height: `${(p.tokens / x.total) * 100}%` }} />)}
                  </div>
                </div>
              ))}
            </div>
            <div className="text-muted-foreground mt-1 flex justify-between text-[10px]"><span>{chartDays[0]}</span><span>Today (UTC)</span></div>
          </div>
          {byProvider.length ? (
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-xs"><tr><th className="text-left font-medium">Service</th><th className="text-right font-medium">Requests</th><th className="text-right font-medium">Tokens in</th><th className="text-right font-medium">Tokens out</th><th className="text-right font-medium">Failed</th></tr></thead>
              <tbody>
                {byProvider.map((x) => (
                  <tr key={x.p} className="border-t">
                    <td className="py-1.5"><span className={cn("mr-2 inline-block size-2 rounded-full", color(x.p))} />{NAMES[x.p] ?? x.p}</td>
                    <td className="text-right tabular-nums">{x.requests.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{x.input.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{x.output.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{x.failed.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-center text-sm">No AI requests in this period yet.</p>
          )}
        </>
      )}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-xl font-semibold tabular-nums" title={value.toLocaleString()}>{fmt.format(value)}</p>
      {hint && <p className="text-muted-foreground text-[11px]">{hint}</p>}
    </div>
  );
}
