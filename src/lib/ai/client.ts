import "server-only";
import type { ZodType } from "zod";
import { loadServerKeys } from "@/lib/server-keys/store";
import { recordAiUsage } from "./usage";
import { AiError, getAiProviders, type AiProvider } from "./provider";
import { callAnthropic } from "./anthropic";
import { callOpenAiCompatible } from "./openai-compatible";

export { AiError, isAiConfigured, isVisionConfigured, aiProviderInfo, aiSetupHint } from "./provider";

export type AiPart = { type: "text"; text: string } | { type: "image"; mediaType: "image/png" | "image/jpeg" | "image/webp"; data: string };
export type AiMessage = { role: "user" | "assistant"; content: string | AiPart[] };

export type StructuredRequest<T> = {
  model: string;
  system: string;
  messages: AiMessage[];
  jsonSchema: Record<string, unknown>;
  schema: ZodType<T>;
  effort: "low" | "medium" | "high";
  maxTokens?: number;
};

export type StructuredResult<T> = { data: T; model: string; usage: { input: number; output: number } };

/** Errors worth trying the next provider for: rate limits, outages and timeouts, not bad requests. */
function shouldFallBack(e: unknown) {
  return e instanceof AiError && (e.status === 429 || e.status === 502 || e.status === 503 || e.status === 504);
}

/**
 * One structured-output call. `task` picks the model: "analyze" for analysis and
 * fixes, "assist" for chat. The user's chosen model's provider goes first; when a
 * provider is rate limited or unreachable, the next configured one is tried.
 */
export async function callStructured<T>(opts: Omit<StructuredRequest<T>, "model"> & { task: "analyze" | "assist" | "vision"; model?: string | null }): Promise<StructuredResult<T>> {
  await loadServerKeys();
  const all = getAiProviders();
  if (!all.length) throw new AiError("AI is not configured on this server.", 503);
  const providers = opts.task === "vision" ? all.filter((p) => p.vision) : all;
  if (!providers.length) throw new AiError("Reading designs needs an AI service that understands images, and none is set up. Please tell your administrator.", 503);
  const { task, model, ...rest } = opts;
  const owner = model ? providers.find((p) => p.choices.some((c) => c.id === model)) : undefined;
  const ordered = owner ? [owner, ...providers.filter((p) => p !== owner)] : providers;
  let last: unknown;
  for (const p of ordered) {
    const req = { ...rest, model: task === "vision" ? p.vision! : p === owner && model ? model : p.models[task] };
    try {
      const result = await callOne(p, req);
      recordAiUsage({ provider: p.id, task, model: result.model || req.model, input: result.usage.input, output: result.usage.output, ok: true });
      return result;
    } catch (e) {
      last = e;
      recordAiUsage({ provider: p.id, task, model: req.model, input: 0, output: 0, ok: false, status: e instanceof AiError ? e.status : null });
      if (!shouldFallBack(e)) throw e;
    }
  }
  if (ordered.length > 1 && last instanceof AiError && last.status === 429) {
    throw new AiError("The AI is busy right now. Try again in a minute.", 429);
  }
  throw last;
}

function callOne<T>(p: AiProvider, req: StructuredRequest<T>) {
  return p.id === "anthropic" ? callAnthropic(p, req) : callOpenAiCompatible(p, req);
}
