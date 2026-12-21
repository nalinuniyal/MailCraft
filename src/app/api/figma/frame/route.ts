import { z } from "zod";
import { requireApiUser, readJson } from "@/lib/api";
import { consumeRateLimit, rateLimitResponse, envInt } from "@/lib/rate-limit";
import { decryptSecret } from "@/lib/crypto/secret";
import { parseFigmaUrl } from "@/lib/ai/design-import";
import { FigmaError, renderFigmaFrame } from "@/lib/integrations/figma";

export const maxDuration = 60;

/** Renders the frame in a Figma link with the person's saved token, for design import. */
export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const json = await readJson<unknown>(req, 4_000);
  if (!json.ok) return json.response;
  const body = z.object({ url: z.string().max(2000) }).safeParse(json.body);
  const link = body.success ? parseFigmaUrl(body.data.url) : null;
  if (!link) return Response.json({ error: "Paste a Figma link like https://www.figma.com/design/… (select the email frame, then Copy link to selection)." }, { status: 400 });
  const { data: row, error } = await auth.supabase.from("figma_settings").select("token_enc").maybeSingle();
  if (error) return Response.json({ error: /figma_settings/.test(error.message) ? "Your database needs the latest update (run supabase/upgrade.sql in Supabase)." : error.message }, { status: 500 });
  if (!row) return Response.json({ error: "Connect Figma first: add a personal access token in Settings → Figma.", code: "figma_not_connected" }, { status: 400 });
  const limit = await consumeRateLimit(auth.supabase, "figma", envInt("FIGMA_RATE_LIMIT_PER_HOUR", 30));
  if (!limit.allowed) return rateLimitResponse(limit);
  try {
    const token = await decryptSecret(row.token_enc);
    return Response.json(await renderFigmaFrame(token, link.fileKey, link.nodeId));
  } catch (e) {
    if (e instanceof FigmaError) return Response.json({ error: e.message }, { status: e.status });
    console.error("[figma]", e);
    return Response.json({ error: "Couldn't load the frame from Figma." }, { status: 502 });
  }
}
