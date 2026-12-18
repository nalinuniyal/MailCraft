import { z } from "zod";
import { requireApiUser, readJson } from "@/lib/api";
import { consumeRateLimit, envInt, rateLimitResponse } from "@/lib/rate-limit";
import { endAgentSession, SalesforceError, sendAgentMessage, startAgentSession } from "@/lib/salesforce/client";
import { loadConnection, tokenFor } from "@/lib/salesforce/server";

export const maxDuration = 120;

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("message"), sessionId: z.string().min(1).max(200), sequenceId: z.number().int().min(1).max(10_000), text: z.string().trim().min(1).max(20_000) }),
  z.object({ action: z.literal("end"), sessionId: z.string().min(1).max(200) }),
]);

/** Proxies the Agentforce Agent API so the access token never reaches the browser. */
export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const json = await readJson<unknown>(req, 64_000);
  if (!json.ok) return json.response;
  const parsed = Body.safeParse(json.body);
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const body = parsed.data;

  if (body.action !== "end") {
    const limit = await consumeRateLimit(auth.supabase, "agentforce", envInt("AGENTFORCE_RATE_LIMIT_PER_HOUR", 200));
    if (!limit.allowed) return rateLimitResponse(limit);
  }
  try {
    const conn = await loadConnection(auth.supabase, auth.user.id);
    if (!conn) return Response.json({ error: "Connect Salesforce first, on the Salesforce page." }, { status: 400 });
    if (!conn.agent_id) return Response.json({ error: "Add your Agentforce agent ID on the Salesforce page to chat with your agent." }, { status: 400 });
    const token = await tokenFor(conn);
    if (body.action === "start") return Response.json(await startAgentSession(token, conn.my_domain_url, conn.agent_id));
    if (body.action === "message") return Response.json({ messages: await sendAgentMessage(token, body.sessionId, body.sequenceId, body.text) });
    await endAgentSession(token, body.sessionId).catch(() => undefined);
    return Response.json({ ok: true });
  } catch (e) {
    const status = e instanceof SalesforceError && e.status && e.status < 500 ? 400 : 502;
    return Response.json({ error: (e as Error).message.slice(0, 500) }, { status });
  }
}
