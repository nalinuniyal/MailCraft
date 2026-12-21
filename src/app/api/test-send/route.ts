import { z } from "zod";
import { requireApiUser, readJson } from "@/lib/api";
import { consumeRateLimit, envInt, rateLimitResponse } from "@/lib/rate-limit";
import { explainSmtpError, resolveSmtp, sendTestEmail } from "@/lib/mail/smtp";
import { toPlainText } from "@/lib/tools/transform";
import { MAX_HTML_BYTES } from "@/lib/email/limits";
import { logActivity } from "@/lib/activity";

export const maxDuration = 60;

const Body = z.object({
  projectId: z.uuid().nullable().optional(),
  to: z.array(z.email()).min(1, "Add at least one recipient.").max(10, "Send to 10 recipients or fewer."),
  subject: z.string().trim().max(250).optional(),
  html: z.string().min(1).max(MAX_HTML_BYTES),
  includeText: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  let cfg;
  try {
    cfg = await resolveSmtp(auth.supabase, auth.user.id);
  } catch {
    return Response.json({ error: "Your saved mail server password can't be read. Enter it again in Settings › Test sending." }, { status: 500 });
  }
  if (!cfg) return Response.json({ error: "Test sends are not set up. Add your mail server in Settings › Test sending." }, { status: 501 });
  const body = await readJson<unknown>(req, MAX_HTML_BYTES + 16_384);
  if (!body.ok) return body.response;
  const parsed = Body.safeParse(body.body);
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const { to, html, projectId } = parsed.data;

  const limit = await consumeRateLimit(auth.supabase, "test-send", envInt("TEST_SEND_RATE_LIMIT_PER_HOUR", 20));
  if (!limit.allowed) return rateLimitResponse(limit);

  const subject = `[Test] ${parsed.data.subject || "Untitled email"}`.slice(0, 260);
  try {
    const result = await sendTestEmail(cfg, { to, subject, html, text: parsed.data.includeText === false ? undefined : toPlainText(html) });
    await logActivity(auth.supabase, "test.sent", projectId ?? null, { recipients: to.length });
    return Response.json({ ok: true, ...result });
  } catch (e) {
    return Response.json({ error: explainSmtpError(e, cfg) }, { status: 502 });
  }
}
