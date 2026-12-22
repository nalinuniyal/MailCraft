/** Settings an admin can add in Settings → Server keys instead of the hosting environment. */
export type ServerKeyField = {
  name: string;
  label: string;
  hint: string;
  group: "ai" | "mail";
  /** Secrets are never shown again; other values are shown so they can be checked. */
  secret: boolean;
  min: number;
  pattern: RegExp;
  placeholder?: string;
};

// Key formats change over time (Google's newer keys don't start with AIza), so only the shape is checked.
const anyKey = /^\S{20,400}$/;

export const SERVER_KEY_FIELDS = [
  { name: "GEMINI_API_KEY", label: "Google AI key", hint: "Free at aistudio.google.com → Get API key.", group: "ai", secret: true, min: 20, pattern: anyKey },
  { name: "GROQ_API_KEY", label: "Groq key", hint: "console.groq.com → API Keys.", group: "ai", secret: true, min: 20, pattern: anyKey },
  { name: "CEREBRAS_API_KEY", label: "Cerebras key", hint: "cloud.cerebras.ai → API Keys.", group: "ai", secret: true, min: 20, pattern: anyKey },
  { name: "ANTHROPIC_API_KEY", label: "Anthropic key", hint: "console.anthropic.com → API Keys.", group: "ai", secret: true, min: 20, pattern: anyKey },
  { name: "XAI_API_KEY", label: "xAI key", hint: "console.x.ai → API Keys.", group: "ai", secret: true, min: 20, pattern: anyKey },
  { name: "SMTP_HOST", label: "Mail server", hint: "For Gmail: smtp.gmail.com", group: "mail", secret: false, min: 3, pattern: /^[A-Za-z0-9.-]{3,253}$/, placeholder: "smtp.gmail.com" },
  { name: "SMTP_PORT", label: "Port", hint: "587 for most providers (465 also works).", group: "mail", secret: false, min: 2, pattern: /^\d{2,5}$/, placeholder: "587" },
  { name: "SMTP_USER", label: "Username", hint: "Usually the full email address.", group: "mail", secret: false, min: 3, pattern: /^\S{3,320}$/, placeholder: "you@gmail.com" },
  { name: "SMTP_PASS", label: "Password", hint: "For Gmail, an app password (Google Account → Security → App passwords).", group: "mail", secret: true, min: 4, pattern: /^.{4,500}$/, placeholder: "App password" },
  { name: "SMTP_FROM", label: "Send as", hint: "Shown as the sender, e.g. Sendable Tests <you@gmail.com>.", group: "mail", secret: false, min: 3, pattern: /^.{3,320}$/, placeholder: "Sendable Tests <you@gmail.com>" },
] as const satisfies readonly ServerKeyField[];

export type ServerKeyName = (typeof SERVER_KEY_FIELDS)[number]["name"];
export const isServerKeyName = (n: string): n is ServerKeyName => SERVER_KEY_FIELDS.some((f) => f.name === n);
export const fieldFor = (n: string): ServerKeyField | undefined => SERVER_KEY_FIELDS.find((f) => f.name === n);
