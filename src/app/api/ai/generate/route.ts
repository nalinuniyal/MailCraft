import { z } from "zod";
import { callStructured } from "@/lib/ai/client";
import { aiRequest, aiErrorResponse } from "@/lib/ai/route";
import { GEN_DESIGN_JSON_SCHEMA, GENERATE_SYSTEM, GenDesignSchema, genToDesign } from "@/lib/ai/design-gen";

export const maxDuration = 300;

const Body = z.object({ brief: z.string().trim().min(10).max(2000), instructions: z.string().max(2000).optional() });

/** Brief → builder design (copy + structure). The client saves it as a new email. */
export async function POST(req: Request) {
  const ctx = await aiRequest(req);
  if ("response" in ctx) return ctx.response;
  const parsed = Body.safeParse(ctx.body);
  if (!parsed.success) return Response.json({ error: "Describe the email in at least a sentence (up to 2,000 characters)." }, { status: 400 });
  const { brief, instructions } = parsed.data;
  try {
    const result = await callStructured({
      model: ctx.model,
      task: "assist",
      system: GENERATE_SYSTEM + (instructions?.trim() ? `\n\nBrand and style notes from the user:\n<style_notes>\n${instructions.trim()}\n</style_notes>` : ""),
      messages: [{ role: "user", content: `<brief>\n${brief}\n</brief>\n\nWrite the email.` }],
      jsonSchema: GEN_DESIGN_JSON_SCHEMA,
      schema: GenDesignSchema,
      effort: "medium",
      maxTokens: 8000,
    });
    const g = result.data;
    return Response.json({ name: g.name || "AI draft", subject: g.subject, preheader: g.preheader, design: genToDesign(g), model: result.model, remaining: ctx.remaining });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
