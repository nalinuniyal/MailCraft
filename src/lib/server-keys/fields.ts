/** Keys an admin can add in Settings → Server keys instead of the hosting settings. */
export const SERVER_KEY_FIELDS = [
  { name: "GEMINI_API_KEY", label: "Google AI key", hint: "Free at aistudio.google.com → Get API key. Starts with AIza.", pattern: /^[A-Za-z0-9_-]{30,60}$/ },
  { name: "GROQ_API_KEY", label: "Groq key", hint: "console.groq.com → API Keys. Starts with gsk_.", pattern: /^gsk_[A-Za-z0-9]{20,100}$/ },
  { name: "CEREBRAS_API_KEY", label: "Cerebras key", hint: "cloud.cerebras.ai → API Keys. Starts with csk-.", pattern: /^csk-[A-Za-z0-9]{20,100}$/ },
  { name: "ANTHROPIC_API_KEY", label: "Anthropic key", hint: "console.anthropic.com → API Keys. Starts with sk-ant-.", pattern: /^sk-ant-[A-Za-z0-9_-]{20,200}$/ },
  { name: "XAI_API_KEY", label: "xAI key", hint: "console.x.ai → API Keys. Starts with xai-.", pattern: /^xai-[A-Za-z0-9]{20,200}$/ },
] as const;

export type ServerKeyName = (typeof SERVER_KEY_FIELDS)[number]["name"];
export const isServerKeyName = (n: string): n is ServerKeyName => SERVER_KEY_FIELDS.some((f) => f.name === n);
