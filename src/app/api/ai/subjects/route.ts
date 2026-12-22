import { z } from "zod";
import { callStructured } from "@/lib/ai/client";
import { aiRequest, aiErrorResponse, AI_MAX_HTML_BYTES } from "@/lib/ai/route";
import { SUBJECTS_JSON_SCHEMA, SUBJECTS_SYSTEM, SubjectsSchema } from "@/lib/ai/design-gen";
import { toPlainText } from "@/lib/tools/transform";

export const maxDuration = 120;

const Body = z.object({
  html: z.string().min(1).max(AI_MAX_HTML_BYTES),
  goal: z.string().max(500).optional(),
  current: z.string().max(250).optional(),
  currentPreheader: z.string().max(250).optional(),
  tone: z.enum(["friendly", "professional", "playful", "urgent", "premium", "plain"]).optional(),
  /** A merge field to weave into some ideas, written in the email's own syntax, e.g. {{first_name}} or %%FirstName%%. */
  personalize: z.string().max(80).regex(/^(%%[A-Za-z_][\w]*%%|\{\{\s*[A-Za-z_][\w.]*\s*\}\}|\*\|[A-Z0-9_]+\|\*)$/).optional(),
  emoji: z.boolean().optional(),
  count: z.number().int().min(3).max(8).optional(),
});

function prompt(text: string, d: z.infer<typeof Body>) {
  const n = d.count ?? 6;
  const lines = [`<email_text>\n${text}\n</email_text>`];
  if (d.current) lines.push(`Current subject: ${d.current}`);
  if (d.currentPreheader) lines.push(`Current preview text: ${d.currentPreheader}`);
  if (d.goal) lines.push(`Goal: ${d.goal}`);
  if (d.tone) lines.push(`Tone: ${d.tone}.`);
  lines.push(d.emoji ? "You may use one fitting emoji in at most half of the subjects." : "Do not use emoji.");
  if (d.personalize) lines.push(`Personalise about half of the ideas with the merge field ${d.personalize}, copied exactly as written (it is replaced with each person's value, such as a first name). Use it naturally, at most once per line.`);
  lines.push(`Write ${n} subject line and preheader pairs.`);
  return lines.join("\n");
}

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
      messages: [{ role: "user", content: prompt(text, parsed.data) }],
      jsonSchema: SUBJECTS_JSON_SCHEMA,
      schema: SubjectsSchema,
      effort: "low",
      maxTokens: 3000,
    });
    return Response.json({ variants: result.data.variants });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
