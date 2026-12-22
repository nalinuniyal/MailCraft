import { isSupabaseConfigured } from "@/lib/env";
import { aiProviderInfo } from "@/lib/ai/client";
import { loadServerKeys } from "@/lib/server-keys/store";

/** Liveness and configuration check for uptime monitors. Reveals no secrets. */
export async function GET() {
  await loadServerKeys();
  return Response.json(
    { ok: true, supabase: isSupabaseConfigured() ? "configured" : "missing", ai: aiProviderInfo() ? "configured" : "missing", time: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
