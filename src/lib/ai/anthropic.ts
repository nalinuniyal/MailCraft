import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AiError, type AiProvider } from "./provider";
import type { StructuredRequest, StructuredResult } from "./client";

let client: Anthropic | null = null;
let clientKey = "";
function getClient(apiKey: string): Anthropic {
  if (!client || clientKey !== apiKey) {
    client = new Anthropic({ apiKey, maxRetries: 2, timeout: 180_000 });
    clientKey = apiKey;
  }
  return client;
}

/**
 * Claude call. Streams internally (long HTML inputs and outputs) and returns the
 * validated object. Server-side fallbacks retry a safety decline on Anthropic's
 * recommended fallback model.
 */
export async function callAnthropic<T>(p: AiProvider, opts: StructuredRequest<T>): Promise<StructuredResult<T>> {
  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = getClient(p.apiKey).beta.messages.stream({
      model: opts.model,
      max_tokens: opts.maxTokens ?? 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
      messages: opts.messages.map((m) => ({
        role: m.role,
        content: typeof m.content === "string" ? m.content : m.content.map((part) => (part.type === "text" ? { type: "text" as const, text: part.text } : { type: "image" as const, source: { type: "base64" as const, media_type: part.mediaType, data: part.data } })),
      })),
      output_config: { effort: opts.effort, format: { type: "json_schema", schema: opts.jsonSchema } },
    });
    message = await stream.finalMessage();
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) { console.error("[ai] anthropic key rejected"); throw new AiError("AI is not available right now because of a server setup problem. Please tell your administrator.", 502); }
    if (err instanceof Anthropic.RateLimitError) throw new AiError("The AI is busy right now. Try again in a minute.", 429);
    if (err instanceof Anthropic.BadRequestError) throw new AiError("The AI could not handle this request. Try again, or try a smaller part of the email.", 502);
    if (err instanceof Anthropic.APIError) throw new AiError("The AI service had a problem. Try again in a minute.", 502);
    throw err;
  }
  if (message.stop_reason === "refusal") throw new AiError("The AI declined this request.", 422);
  if (message.stop_reason === "max_tokens") throw new AiError("The AI's answer was too long and got cut off. Try a smaller email or a narrower question.", 502);
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AiError("The AI returned an answer that could not be read. Try again.", 502);
  }
  const parsed = opts.schema.safeParse(raw);
  if (!parsed.success) throw new AiError("The AI returned an answer in an unexpected shape. Try again.", 502);
  return { data: parsed.data, model: message.model, usage: { input: message.usage.input_tokens, output: message.usage.output_tokens } };
}
