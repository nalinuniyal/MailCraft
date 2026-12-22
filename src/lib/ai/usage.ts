import "server-only";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type UsageEntry = { provider: string; task: string; model: string; input: number; output: number; ok: boolean; status?: number | null };

async function write(entry: UsageEntry, client: ReturnType<typeof createClient>) {
  try {
    const supabase = await client;
    const { error } = await supabase.rpc("record_ai_usage", {
      p_provider: entry.provider, p_task: entry.task, p_model: entry.model,
      p_input: Math.max(0, Math.round(entry.input)), p_output: Math.max(0, Math.round(entry.output)),
      p_ok: entry.ok, p_status: entry.status ?? null,
    });
    if (error && !/record_ai_usage/.test(error.message)) console.error("[ai] could not record usage", error.message);
  } catch (e) {
    console.error("[ai] could not record usage", e);
  }
}

/** Records one AI request for the admin usage view, after the response is sent. Never throws. */
export function recordAiUsage(entry: UsageEntry) {
  // Read the session now, while the request's cookies are still available.
  const client = createClient();
  client.catch(() => {});
  try {
    after(() => write(entry, client));
  } catch {
    // Outside a request (scripts, tests): write directly and ignore the result.
    void write(entry, client);
  }
}
