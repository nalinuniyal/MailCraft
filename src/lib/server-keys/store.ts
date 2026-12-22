import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/types/database";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { decryptSecret } from "@/lib/crypto/secret";
import { isServerKeyName } from "./fields";

/**
 * Server keys an admin saved in the app (Settings → Server keys). They are stored
 * encrypted in app_secrets and decrypted here, on the server only. The hosting
 * environment always wins over a stored value.
 */
let stored: Record<string, string> = {};
let loadedAt = 0;
let inflight: Promise<void> | null = null;
const TTL_MS = 60_000;

/** A server setting: the environment first, then a key saved in the app. */
export function serverValue(name: string): string | undefined {
  return process.env[name]?.trim() || stored[name] || undefined;
}

/** The environment with keys saved in the app filled in where the environment has none. */
export function serverEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const [k, v] of Object.entries(stored)) if (!env[k]?.trim()) env[k] = v;
  return env;
}

/** A saved value, for showing non-secret settings (such as the mail server) to admins. */
export function storedValue(name: string): string | undefined {
  return stored[name];
}

/** Names of the keys saved in the app (never their values). */
export function storedKeyNames(): string[] {
  return Object.keys(stored);
}

async function fetchStored() {
  // get_app_secrets returns ciphertext only, so the public key is enough to call it.
  const supabase = createServerClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, { cookies: { getAll: () => [], setAll: () => {} } });
  const { data, error } = await supabase.rpc("get_app_secrets");
  if (error) {
    if (!/get_app_secrets/.test(error.message)) console.error("[keys] could not load server keys", error.message);
    return;
  }
  const next: Record<string, string> = {};
  for (const row of data ?? []) {
    if (!isServerKeyName(row.name)) continue;
    try {
      next[row.name] = await decryptSecret(row.value_enc);
    } catch {
      console.error(`[keys] could not decrypt ${row.name}; save it again in Settings → Server keys`);
    }
  }
  stored = next;
  loadedAt = Date.now();
}

/** Loads (at most once a minute) the keys saved in the app. Call before reading AI settings. */
export async function loadServerKeys(opts: { force?: boolean } = {}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  if (!opts.force && Date.now() - loadedAt < TTL_MS) return;
  inflight ??= fetchStored().finally(() => { inflight = null; });
  await inflight;
}
