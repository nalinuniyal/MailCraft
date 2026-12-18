import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, SalesforceConnectionRow } from "@/lib/types/database";
import { decryptSecret } from "@/lib/crypto/secret";
import { getToken, SalesforceError, type SfToken } from "./client";

// Short-lived per-instance token cache. Salesforce tokens last longer; 10 minutes keeps revocations quick.
const cache = new Map<string, { token: SfToken; at: number }>();
const TTL = 10 * 60 * 1000;

export async function loadConnection(supabase: SupabaseClient<Database>, userId: string): Promise<SalesforceConnectionRow | null> {
  const { data, error } = await supabase.from("salesforce_connections").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new SalesforceError(`Could not read the Salesforce connection: ${error.message}`);
  return data;
}

export async function tokenFor(conn: SalesforceConnectionRow, opts: { fresh?: boolean } = {}): Promise<SfToken> {
  const key = `${conn.user_id}:${conn.my_domain_url}:${conn.client_id}:${conn.updated_at}`;
  const hit = cache.get(key);
  if (!opts.fresh && hit && Date.now() - hit.at < TTL) return hit.token;
  const token = await getToken({ myDomainUrl: conn.my_domain_url, clientId: conn.client_id, clientSecret: await decryptSecret(conn.client_secret_enc) });
  cache.set(key, { token, at: Date.now() });
  return token;
}

export function clearTokenCache(userId: string) {
  for (const k of cache.keys()) if (k.startsWith(`${userId}:`)) cache.delete(k);
}
