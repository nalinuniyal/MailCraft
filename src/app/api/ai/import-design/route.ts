import { z } from "zod";
import { AiError, callStructured, type AiPart } from "@/lib/ai/client";
import { renderDesign } from "@/lib/builder/render";
import { aiRequest, aiErrorResponse } from "@/lib/ai/route";
import { GEN_DESIGN_JSON_SCHEMA, GenDesignSchema, genToDesign } from "@/lib/ai/design-gen";
import { IMPORT_BLOCKS_SYSTEM, IMPORT_HTML_JSON_SCHEMA, IMPORT_HTML_SYSTEM, ImportHtmlSchema, MAX_DESIGN_BASE64, MAX_DESIGN_IMAGES, parseImageDataUrl } from "@/lib/ai/design-import";
import { sanitizeEmailHtml } from "@/lib/email/sanitize";
import { MAX_HTML_BYTES } from "@/lib/email/limits";

export const maxDuration = 300;

const Body = z.object({
  images: z.array(z.string().max(MAX_DESIGN_BASE64 + 100)).min(1).max(MAX_DESIGN_IMAGES),
  output: z.enum(["blocks", "html"]),
  notes: z.string().max(2000).optional(),
});

/** Picture of a design (Figma frame, screenshot, PDF page) → builder design or HTML email. */
export async function POST(req: Request) {
  const ctx = await aiRequest(req, { maxBytes: MAX_DESIGN_BASE64 + 200_000 });
  if ("response" in ctx) return ctx.response;
  const parsed = Body.safeParse(ctx.body);
  if (!parsed.success) return Response.json({ error: "Upload an image of the design (PNG, JPG or WebP)." }, { status: 400 });
  const { images, output, notes } = parsed.data;
  const parts: AiPart[] = [];
  let total = 0;
  for (const url of images) {
    const img = parseImageDataUrl(url);
    if (!img) return Response.json({ error: "Only PNG, JPG and WebP images can be read." }, { status: 400 });
    total += img.data.length;
    parts.push({ type: "image", ...img });
  }
  if (total > MAX_DESIGN_BASE64) return Response.json({ error: "The design is too large. Try a smaller export (1x scale is plenty)." }, { status: 413 });
  const ask = `${images.length > 1 ? `These ${images.length} images are consecutive slices of one email design, top to bottom.` : "This image is the email design."}${notes?.trim() ? `\n\n<notes>\n${notes.trim()}\n</notes>` : ""}\n\nRecreate it as blocks.`;
  parts.push({ type: "text", text: ask });
  const blocks = () => callStructured({ task: "vision", system: IMPORT_BLOCKS_SYSTEM, messages: [{ role: "user", content: parts }], jsonSchema: GEN_DESIGN_JSON_SCHEMA, schema: GenDesignSchema, effort: "medium", maxTokens: 8000 });
  try {
    if (output === "blocks") {
      const g = (await blocks()).data;
      return Response.json({ output, name: g.name || "Imported design", subject: g.subject, preheader: g.preheader, design: genToDesign(g), remaining: ctx.remaining });
    }
    let r;
    try {
      r = await callStructured({ task: "vision", system: IMPORT_HTML_SYSTEM, messages: [{ role: "user", content: [...parts.slice(0, -1), { type: "text", text: ask.replace("Recreate it as blocks.", "Write the HTML email.") }] }], jsonSchema: IMPORT_HTML_JSON_SCHEMA, schema: ImportHtmlSchema, effort: "medium", maxTokens: 16000 });
    } catch (e) {
      // Full HTML is a long answer. When the AI is busy or its answer breaks, fall back to
      // blocks rendered with our own email-safe code, so the person still gets working HTML.
      if (!(e instanceof AiError) || ![429, 502].includes(e.status)) throw e;
      const g = (await blocks()).data;
      const design = genToDesign(g);
      return Response.json({ output, simplified: true, name: g.name || "Imported design", subject: g.subject, preheader: g.preheader, html: renderDesign(design, { title: g.name }), remaining: ctx.remaining });
    }
    const { html, report } = sanitizeEmailHtml(r.data.html);
    if (new TextEncoder().encode(html).length > MAX_HTML_BYTES) return Response.json({ error: "The generated email was too large. Try a smaller part of the design." }, { status: 502 });
    return Response.json({ output, name: r.data.name || "Imported design", subject: r.data.subject, preheader: r.data.preheader, html, removed: report.removedElements.length + report.removedAttributes.length, remaining: ctx.remaining });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
