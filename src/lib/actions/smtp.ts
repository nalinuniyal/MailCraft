"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret, isSecretKeyConfigured } from "@/lib/crypto/secret";
import { cleanPassword, explainSmtpError, normalizeFrom, secureFor, sendTestEmail, verifySmtp, type SmtpConfig } from "@/lib/mail/smtp";
import { consumeRateLimit, envInt } from "@/lib/rate-limit";
import type { ActionResult } from "./projects";

const Input = z.object({
  host: z.string().trim().min(1, "Enter the mail server.").max(253).regex(/^[A-Za-z0-9.-]+$/, "The server looks like smtp.example.com, without https:// or a port."),
  port: z.coerce.number().int().min(1).max(65535),
  username: z.string().trim().max(320).optional(),
  password: z.string().max(500).optional(),
  from: z.string().trim().min(3, "Enter the From address.").max(320),
  /** Sends one email to this address after connecting, so you can see it arrive. */
  testTo: z.email().optional(),
});

const upgradeMsg = "Your database needs the latest update. In Supabase, run supabase/upgrade.sql in the SQL Editor, then try again.";

export async function saveSmtpSettings(input: z.input<typeof Input>): Promise<ActionResult<{ verified: true; sentTo?: string }>> {
  const user = await requireUser();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!isSecretKeyConfigured()) return { ok: false, error: "The server has no INTEGRATION_SECRET_KEY, so it can't store mail passwords safely. Add it in Vercel (openssl rand -base64 32) and redeploy, or set the SMTP_* variables there instead." };
  const supabase = await createClient();
  const limit = await consumeRateLimit(supabase, "smtp-verify", envInt("SMTP_VERIFY_RATE_LIMIT_PER_HOUR", 20));
  if (!limit.allowed) return { ok: false, error: "Too many attempts in the last hour. Try again later." };
  const { data: existing, error: readErr } = await supabase.from("smtp_settings").select("password_enc").eq("user_id", user.id).maybeSingle();
  if (readErr) return { ok: false, error: /smtp_settings/.test(readErr.message) ? upgradeMsg : readErr.message };

  const d = parsed.data;
  const username = d.username || undefined;
  let pass = d.password ? cleanPassword(d.password) : undefined;
  if (!pass && existing?.password_enc) pass = await decryptSecret(existing.password_enc).catch(() => undefined);
  if (username && !pass) return { ok: false, error: "Enter the password." };
  const cfg: SmtpConfig = { host: d.host, port: d.port, secure: secureFor(d.port), user: username, pass, from: normalizeFrom(d.from, username), source: "account" };
  try {
    await verifySmtp(cfg);
    if (d.testTo) await sendTestEmail(cfg, { to: [d.testTo], subject: "Sendable is connected to your mail server", html: "<p>Test sends from Sendable will come from this server.</p>", text: "Test sends from Sendable will come from this server." });
  } catch (e) {
    return { ok: false, error: explainSmtpError(e, cfg) };
  }
  const { error } = await supabase.from("smtp_settings").upsert({
    user_id: user.id, host: cfg.host, port: cfg.port, secure: cfg.secure, username: username ?? null,
    password_enc: pass ? await encryptSecret(pass) : null, from_address: cfg.from, last_verified_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: /smtp_settings/.test(error.message) ? upgradeMsg : error.message };
  revalidatePath("/settings");
  revalidatePath("/test", "layout");
  return { ok: true, data: { verified: true, sentTo: d.testTo } };
}

export async function deleteSmtpSettings(): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("smtp_settings").delete().eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings");
  revalidatePath("/test", "layout");
  return { ok: true, data: undefined };
}
