import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { SmtpSummary } from "@/components/mail/smtp-form";

/** The user's saved mail server, without the password. Null on databases without the table yet. */
export async function loadSmtpSummary(supabase: SupabaseClient<Database>, userId: string): Promise<{ summary: SmtpSummary | null; tableMissing: boolean }> {
  const { data, error } = await supabase.from("smtp_settings").select("host, port, username, from_address, password_enc, last_verified_at").eq("user_id", userId).maybeSingle();
  if (error) return { summary: null, tableMissing: true };
  return {
    summary: data ? { host: data.host, port: data.port, username: data.username, from: data.from_address, hasPassword: !!data.password_enc, lastVerifiedAt: data.last_verified_at } : null,
    tableMissing: false,
  };
}
