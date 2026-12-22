import "server-only";
import { serverValue } from "@/lib/server-keys/store";

/* Which AI provider Sendable talks to. The only module that reads AI keys,
 * together with the two clients. "server-only" makes any import from a client
 * component a build error, so keys never reach the browser. */

export type AiProviderId = "anthropic" | "xai" | "gemini" | "cerebras" | "groq";

export type AiProvider = {
  id: AiProviderId;
  /** Shown in the UI, e.g. "Claude". */
  label: string;
  apiKey: string;
  /** OpenAI-compatible base URL (every provider except Anthropic). */
  baseUrl?: string;
  models: { analyze: string; assist: string };
  /** Model that can read images (design import), or null when this provider has none. */
  vision: string | null;
  /** Models a user may pick in Settings for this provider. */
  choices: AiModelChoice[];
};

export type AiModelChoice = { id: string; label: string; note: string; provider?: string };

/** Per-provider model menu. Users pick one in Settings; the server only accepts ids from this list. */
const CHOICES: Record<AiProviderId, AiModelChoice[]> = {
  anthropic: [
    { id: "claude-opus-5-5", label: "Claude Opus 5.5", note: "Most capable. Best for analysis, fixes and full drafts." },
    { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", note: "Fast and strong. A good everyday choice." },
    { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", note: "Fastest and cheapest. Good for copy tweaks." },
  ],
  xai: [
    { id: "grok-4", label: "Grok 4", note: "xAI's most capable model." },
    { id: "grok-3-mini", label: "Grok 3 Mini", note: "Faster and cheaper." },
  ],
  gemini: [
    { id: "gemini-flash-latest", label: "Gemini Flash", note: "Google's latest Flash. Free tier with generous daily limits." },
    { id: "gemini-flash-lite-latest", label: "Gemini Flash-Lite", note: "Fastest Gemini, highest free-tier limits." },
  ],
  cerebras: [
    { id: "gpt-oss-120b", label: "GPT-OSS 120B (Cerebras)", note: "Very fast. Free tier with a large daily token allowance." },
  ],
  groq: [
    { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B", note: "Best quality on Groq." },
    { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B", note: "Faster, uses fewer free-tier tokens." },
  ],
};

const PRESETS: Record<AiProviderId, { label: string; keyVar: string; aliases?: string[]; baseUrl?: string; analyze: string; assist: string; vision: string | null }> = {
  anthropic: { label: "Claude", keyVar: "ANTHROPIC_API_KEY", analyze: "claude-opus-5-5", assist: "claude-sonnet-5-5", vision: "claude-sonnet-5-5" },
  xai: { label: "Grok", keyVar: "XAI_API_KEY", aliases: ["GROK_API_KEY"], baseUrl: "https://api.x.ai/v1", analyze: "grok-4", assist: "grok-4", vision: "grok-4" },
  gemini: { label: "Gemini", keyVar: "GEMINI_API_KEY", aliases: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY"], baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", analyze: "gemini-flash-latest", assist: "gemini-flash-latest", vision: "gemini-flash-latest" },
  cerebras: { label: "Cerebras", keyVar: "CEREBRAS_API_KEY", baseUrl: "https://api.cerebras.ai/v1", analyze: "gpt-oss-120b", assist: "gpt-oss-120b", vision: null },
  groq: { label: "Groq", keyVar: "GROQ_API_KEY", baseUrl: "https://api.groq.com/openai/v1", analyze: "openai/gpt-oss-120b", assist: "openai/gpt-oss-120b", vision: "qwen/qwen3.8-27b" },
};

/** Default preference when AI_PROVIDER isn't set: paid keys first, then the free tiers with the most room. */
const ORDER: AiProviderId[] = ["anthropic", "xai", "gemini", "cerebras", "groq"];

const keyFor = (id: AiProviderId) => [PRESETS[id].keyVar, ...(PRESETS[id].aliases ?? [])].map((k) => serverValue(k)).find(Boolean);

function build(id: AiProviderId, primary: boolean): AiProvider | null {
  const env = process.env;
  const preset = PRESETS[id];
  const apiKey = keyFor(id);
  if (!apiKey) return null;
  // AI_MODEL_* and AI_BASE_URL only apply to the main provider. Legacy ANTHROPIC_MODEL_* names still work for Claude.
  const legacy = id === "anthropic" ? { analyze: env.ANTHROPIC_MODEL_ANALYZE, assist: env.ANTHROPIC_MODEL_ASSIST } : {};
  return {
    id,
    label: preset.label,
    apiKey,
    baseUrl: (primary && id !== "anthropic" && env.AI_BASE_URL) || preset.baseUrl,
    models: {
      analyze: (primary && env.AI_MODEL_ANALYZE) || legacy.analyze || preset.analyze,
      assist: (primary && env.AI_MODEL_ASSIST) || legacy.assist || preset.assist,
    },
    vision: (primary && env.AI_MODEL_VISION) || preset.vision,
    choices: CHOICES[id].map((c) => ({ ...c, provider: preset.label })),
  };
}

/**
 * Every provider with a key, main one first. AI_PROVIDER picks the main one
 * (anthropic | xai | gemini | cerebras | groq); the rest are fallbacks used
 * when the main one is rate limited or down. AI_FALLBACK=off disables that.
 */
export function getAiProviders(): AiProvider[] {
  const wanted = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (wanted && !(wanted in PRESETS)) return [];
  const main = wanted ? (wanted as AiProviderId) : ORDER.find((p) => keyFor(p));
  if (!main) return [];
  const first = build(main, true);
  if (!first) return [];
  if (/^(off|false|0|no)$/i.test(process.env.AI_FALLBACK ?? "")) return [first];
  const rest = ORDER.filter((id) => id !== main).map((id) => build(id, false)).filter((p): p is AiProvider => p !== null);
  return [first, ...rest];
}

export function getAiProvider(): AiProvider | null {
  return getAiProviders()[0] ?? null;
}

export function isAiConfigured(): boolean {
  return getAiProvider() !== null;
}

/** Whether any configured provider can read images (needed to turn a design into an email). */
export function isVisionConfigured(): boolean {
  return getAiProviders().some((p) => p.vision);
}

/** Public, secret-free description for the UI and health check. */
export function aiProviderInfo(): { id: AiProviderId; label: string; models: AiProvider["models"]; choices: AiModelChoice[]; fallbacks: string[] } | null {
  const all = getAiProviders();
  const p = all[0];
  return p ? { id: p.id, label: p.label, models: p.models, choices: all.flatMap((x) => x.choices), fallbacks: all.slice(1).map((x) => x.label) } : null;
}

/** The env var a misconfigured AI_PROVIDER is missing, for error messages. */
export function aiSetupHint(): string {
  const wanted = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (wanted && !(wanted in PRESETS)) return `AI_PROVIDER="${wanted}" is not supported. Use anthropic, xai, gemini, cerebras or groq.`;
  if (wanted) return `AI_PROVIDER is ${wanted} but ${PRESETS[wanted as AiProviderId].keyVar} is not set.`;
  return "Add GEMINI_API_KEY (free at aistudio.google.com), CEREBRAS_API_KEY, GROQ_API_KEY, ANTHROPIC_API_KEY or XAI_API_KEY to the server environment.";
}

export class AiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
