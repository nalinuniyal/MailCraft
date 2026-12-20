import { z } from "zod";
import { callStructured } from "@/lib/ai/client";
import { aiRequest, aiErrorResponse, AI_MAX_HTML_BYTES } from "@/lib/ai/route";
import { SUBJECTS_JSON_SCHEMA, SUBJECTS_SYSTEM, SubjectsSchema } from "@/lib/ai/design-gen";
import { toPlainText } from "@/lib/tools/transform";

export const maxDuration = 120;

const Body = z.object({ html: z.string().min(1).max(AI_MAX_HTML_BYTES), goal: z.string().max(500).optional(), current: z.string().max(250).optional() });

/** Subject line + preheader ideas. Only the email's text is sent, which keeps it fast and cheap. */
export async function POST(req: Request) {
  const ctx = await aiRequest(req);
  if ("response" in ctx) return ctx.response;
  const parsed = Body.safeParse(ctx.body);
  if (!parsed.success) return Response.json({ error: "Send the email HTML." }, { status: 400 });
  const text = toPlainText(parsed.data.html).slice(0, 6000);
  try {
    const result = await callStructured({
      model: ctx.model,
      task: "assist",
      system: SUBJECTS_SYSTEM,
      messages: [{ role: "user", content: `<email_text>\n${text}\n</email_text>${parsed.data.current ? `\nCurrent subject: ${parsed.data.current}` : ""}${parsed.data.goal ? `\nGoal: ${parsed.data.goal}` : ""}\n\nWrite 6 subject line and preheader pairs.` }],
      jsonSchema: SUBJECTS_JSON_SCHEMA,
      schema: SubjectsSchema,
      effort: "low",
      maxTokens: 3000,
    });
    return Response.json({ variants: result.data.variants, model: result.model });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
