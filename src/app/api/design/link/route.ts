import { z } from "zod";
import { requireApiUser, readJson } from "@/lib/api";
import { consumeRateLimit, rateLimitResponse, envInt } from "@/lib/rate-limit";
import { decryptSecret } from "@/lib/crypto/secret";
import { parseFigmaUrl } from "@/lib/ai/design-import";
import { FigmaError, renderFigmaFrame } from "@/lib/integrations/figma";
import { DesignLinkError, loadDesignLink } from "@/lib/integrations/design-link";

export const maxDuration = 60;

/**
 * Design link → image for design import. Figma links render the frame with the
 * person's saved token; any other public link (Adobe XD, Drive, Dropbox, a
 * direct image or PDF) is fetched, falling back to the page's preview image.
 */
export async function POST(req: Request) {
  const auth = await requireApiUser();
  if ("error" in auth) return auth.error;
  const json = await readJson<unknown>(req, 4_000);
  if (!json.ok) return json.response;
  const body = z.object({ url: z.string().trim().max(2000) }).safeParse(json.body);
  let url: URL | null = null;
  try {
    url = body.success ? new URL(body.data.url) : null;
  } catch {
    url = null;
  }
  if (!url || !/^https?:$/.test(url.protocol)) return Response.json({ error: "Paste a full link starting with https://" }, { status: 400 });
  const limit = await consumeRateLimit(auth.supabase, "design-link", envInt("DESIGN_LINK_RATE_LIMIT_PER_HOUR", 30));
  if (!limit.allowed) return rateLimitResponse(limit);

  const figma = parseFigmaUrl(url.toString());
  if (/(^|\.)figma\.com$/i.test(url.hostname)) {
    if (!figma) return Response.json({ error: "That Figma link isn't a design file. In Figma, right-click the email frame → Copy link to selection." }, { status: 400 });
    const { data: row, error } = await auth.supabase.from("figma_settings").select("token_enc").maybeSingle();
    if (error) return Response.json({ error: /figma_settings/.test(error.message) ? "Your database needs the latest update (run supabase/upgrade.sql in Supabase)." : "Couldn't read your Figma connection." }, { status: 500 });
    if (!row) return Response.json({ error: "Connect Figma first: add a personal access token in Settings → Figma.", code: "figma_not_connected" }, { status: 400 });
    try {
      const token = await decryptSecret(row.token_enc);
      return Response.json(await renderFigmaFrame(token, figma.fileKey, figma.nodeId));
    } catch (e) {
      if (e instanceof FigmaError) return Response.json({ error: e.message }, { status: e.status });
      console.error("[figma]", e);
      return Response.json({ error: "Couldn't use your saved Figma token. Remove it in Settings → Figma and add it again." }, { status: 502 });
    }
  }
  try {
    return Response.json(await loadDesignLink(url.toString()));
  } catch (e) {
    if (e instanceof DesignLinkError) return Response.json({ error: e.message }, { status: e.status });
    console.error("[design-link]", e);
    return Response.json({ error: "Couldn't open that link. Upload the file instead." }, { status: 502 });
  }
}
