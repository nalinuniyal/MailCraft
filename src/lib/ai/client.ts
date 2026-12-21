import "server-only";
import type { ZodType } from "zod";
import { AiError, getAiProviders, type AiProvider } from "./provider";
import { callAnthropic } from "./anthropic";
import { callOpenAiCompatible } from "./openai-compatible";

export { AiError, isAiConfigured, aiProviderInfo, aiSetupHint } from "./provider";

export type AiMessage = { role: "user" | "assistant"; content: string };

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
export async function callStructured<T>(opts: Omit<StructuredRequest<T>, "model"> & { task: "analyze" | "assist"; model?: string | null }): Promise<StructuredResult<T>> {
  const providers = getAiProviders();
  if (!providers.length) throw new AiError("AI is not configured on this server.", 503);
  const { task, model, ...rest } = opts;
  const owner = model ? providers.find((p) => p.choices.some((c) => c.id === model)) : undefined;
  const ordered = owner ? [owner, ...providers.filter((p) => p !== owner)] : providers;
  let last: unknown;
  for (const p of ordered) {
    const req = { ...rest, model: p === owner && model ? model : p.models[task] };
    try {
      return await callOne(p, req);
    } catch (e) {
      last = e;
      if (!shouldFallBack(e)) throw e;
    }
  }
  if (ordered.length > 1 && last instanceof AiError && last.status === 429) {
    throw new AiError(`Every AI provider set up on this server (${ordered.map((p) => p.label).join(", ")}) is at its free-tier limit right now. Try again in a minute.`, 429);
  }
  throw last;
}

function callOne<T>(p: AiProvider, req: StructuredRequest<T>) {
  return p.id === "anthropic" ? callAnthropic(p, req) : callOpenAiCompatible(p, req);
}
