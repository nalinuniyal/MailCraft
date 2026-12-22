import "server-only";
import nodemailer from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { decryptSecret } from "@/lib/crypto/secret";
import { loadServerKeys, serverEnv } from "@/lib/server-keys/store";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
  /** Where the settings came from, for messages. */
  source: "account" | "server";
}

/** Removes quotes people often paste around values in hosting dashboards. */
export function unquote(v: string | undefined) {
  const t = (v ?? "").trim();
  return /^(["']).*\1$/.test(t) ? t.slice(1, -1).trim() : t;
}

/** Google and Microsoft show app passwords in groups ("abcd efgh ijkl mnop"); the spaces aren't part of it. */
export function cleanPassword(v: string | undefined) {
  const t = unquote(v);
  return /^[a-z]{4}( [a-z]{4}){3}$/i.test(t) ? t.replace(/ /g, "") : t;
}

/** Port 465 means TLS from the start; 587 and 25 upgrade with STARTTLS. A mismatch is the most common setup error, so the port wins. */
export function secureFor(port: number, flag?: string | boolean) {
  if (port === 465) return true;
  if (port === 587 || port === 25 || port === 2525) return false;
  return flag === true || flag === "true";
}

/** Accepts "Name <a@b.c>", "a@b.c", or just a name (then the login address is used). */
export function normalizeFrom(from: string, user?: string) {
  const f = unquote(from).replace(/^"(.*)"(\s*<)/, "$1$2");
  if (/<[^<>\s@]+@[^<>\s@]+>$/.test(f) || /^[^\s@<>]+@[^\s@<>]+$/.test(f)) return f;
  if (user && /@/.test(user)) return f ? `${f.replace(/[<>"]/g, "").trim()} <${user}>` : user;
  return f;
}

/** Reads SMTP settings from env. Returns null when test sends are not configured there. */
export function smtpConfig(env: NodeJS.ProcessEnv = serverEnv()): SmtpConfig | null {
  const host = unquote(env.SMTP_HOST);
  const user = unquote(env.SMTP_USER) || undefined;
  const from = normalizeFrom(env.SMTP_FROM ?? "", user);
  if (!host || !from) return null;
  const port = Number(unquote(env.SMTP_PORT)) || 587;
  return { host, port, secure: secureFor(port, unquote(env.SMTP_SECURE)), user, pass: cleanPassword(env.SMTP_PASS) || undefined, from, source: "server" };
}

export function isTestSendConfigured() {
  return smtpConfig() !== null;
}

/** The signed-in user's own mail server if they saved one in Settings, otherwise the server's. */
export async function resolveSmtp(supabase: SupabaseClient<Database>, userId: string): Promise<SmtpConfig | null> {
  const { data } = await supabase.from("smtp_settings").select("*").eq("user_id", userId).maybeSingle();
  if (data) {
    return {
      host: data.host, port: data.port, secure: secureFor(data.port, data.secure),
      user: data.username ?? undefined, pass: data.password_enc ? await decryptSecret(data.password_enc) : undefined,
      from: normalizeFrom(data.from_address, data.username ?? undefined), source: "account",
    };
  }
  await loadServerKeys();
  return smtpConfig();
}

function transportFor(cfg: SmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

/** Turns nodemailer errors into a sentence that says what to change. */
export function explainSmtpError(e: unknown, cfg: Pick<SmtpConfig, "host" | "port">): string {
  const err = e as { code?: string; responseCode?: number; message?: string };
  const msg = err.message ?? String(e);
  const gmail = /gmail|google/i.test(cfg.host);
  const office = /office365|outlook/i.test(cfg.host);
  if (err.code === "EAUTH" || err.responseCode === 535 || err.responseCode === 534) {
    if (gmail) return "Google rejected the sign-in. Use a 16-letter app password (myaccount.google.com/apppasswords), not your normal password, and the same Google address as the username.";
    if (office) return "Microsoft rejected the sign-in. Your admin must turn on Authenticated SMTP for this mailbox, and accounts with multi-factor sign-in need an app password.";
    return `The mail server rejected the username or password (${msg.slice(0, 160)}).`;
  }
  if (err.code === "ESOCKET" && /wrong version number|ssl3_get_record/i.test(msg)) return `TLS mismatch on port ${cfg.port}. Use port 587 (STARTTLS) or 465 (SSL).`;
  if (err.code === "ETIMEDOUT" || err.code === "ECONNECTION" || /timeout/i.test(msg)) return `Couldn't connect to ${cfg.host} on port ${cfg.port}. Check the host and port; some providers block port 25, so use 587.`;
  if (err.code === "EDNS" || /ENOTFOUND|EAI_AGAIN/.test(msg)) return `The mail server "${cfg.host}" doesn't exist. Check the host name.`;
  if (err.code === "EENVELOPE" || err.responseCode === 553 || err.responseCode === 550) return `The server refused the sender or a recipient: ${msg.slice(0, 200)}. With Gmail and Microsoft 365 the From address must be your own address or an approved alias.`;
  return `The mail server refused the message: ${msg.slice(0, 240)}`;
}

export async function verifySmtp(cfg: SmtpConfig) {
  await transportFor(cfg).verify();
}

export async function sendTestEmail(cfg: SmtpConfig, msg: { to: string[]; subject: string; html: string; text?: string }) {
  const info = await transportFor(cfg).sendMail({ from: cfg.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text });
  return { messageId: info.messageId, accepted: info.accepted.map(String), rejected: info.rejected.map(String) };
}
