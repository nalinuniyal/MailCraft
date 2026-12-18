import "server-only";
import nodemailer from "nodemailer";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
}

/** Reads SMTP settings from env. Returns null when test sends are not configured. */
export function smtpConfig(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const from = env.SMTP_FROM?.trim();
  if (!host || !from) return null;
  const port = Number(env.SMTP_PORT) || 587;
  const secure = env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465;
  return { host, port, secure, user: env.SMTP_USER?.trim() || undefined, pass: env.SMTP_PASS || undefined, from };
}

export function isTestSendConfigured() {
  return smtpConfig() !== null;
}

export async function sendTestEmail(cfg: SmtpConfig, msg: { to: string[]; subject: string; html: string; text?: string }) {
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 15_000,
    socketTimeout: 30_000,
  });
  const info = await transport.sendMail({ from: cfg.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text });
  return { messageId: info.messageId, accepted: info.accepted.map(String), rejected: info.rejected.map(String) };
}
