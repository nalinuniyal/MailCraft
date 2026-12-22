import "server-only";
import { createHash, hkdfSync } from "node:crypto";

/**
 * AES-256-GCM encryption for third-party secrets stored in the database
 * (Salesforce consumer secrets, Figma tokens, SMTP passwords).
 *
 * Preferred key: INTEGRATION_SECRET_KEY, 32 random bytes in base64 (`openssl rand -base64 32`).
 *   Format: v1.<iv base64>.<ciphertext+tag base64>
 *
 * Fallback when INTEGRATION_SECRET_KEY is not set: a key derived (HKDF-SHA256) from a secret
 * that the server already has, such as the AI key. That keeps integrations working on hosts
 * where adding a new variable is hard. Changing or removing that source secret means saved
 * secrets can no longer be read and have to be entered again.
 *   Format: d1.<source tag>.<iv base64>.<ciphertext+tag base64>
 * The tag is a short hash of the variable name, so the stored value doesn't say which one it is.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

/** Server-only secrets that can stand in for INTEGRATION_SECRET_KEY, most stable first. */
export const FALLBACK_SOURCES = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_SECRET_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "GROQ_API_KEY",
  "CEREBRAS_API_KEY",
  "ANTHROPIC_API_KEY",
  "XAI_API_KEY",
  "GROK_API_KEY",
] as const;

const MIN_SOURCE_LENGTH = 20;

function b64(bytes: ArrayBuffer | Uint8Array) {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString("base64");
}

function primaryKeyBytes(env: NodeJS.ProcessEnv) {
  try {
    const raw = Buffer.from(env.INTEGRATION_SECRET_KEY?.trim() ?? "", "base64");
    return raw.length === 32 ? raw : null;
  } catch {
    return null;
  }
}

function tagFor(name: string) {
  return createHash("sha256").update(`sendable-key-source:${name}`).digest("hex").slice(0, 8);
}

function sources(env: NodeJS.ProcessEnv) {
  return FALLBACK_SOURCES.flatMap((name) => {
    const value = env[name]?.trim();
    return value && value.length >= MIN_SOURCE_LENGTH ? [{ name, value, tag: tagFor(name) }] : [];
  });
}

function derive(value: string) {
  return Buffer.from(hkdfSync("sha256", value, "sendable-integration-secrets", "aes-256-gcm v1", 32));
}

const importKey = (raw: Uint8Array) => crypto.subtle.importKey("raw", new Uint8Array(raw), "AES-GCM", false, ["encrypt", "decrypt"]);

export function isSecretKeyConfigured(env: NodeJS.ProcessEnv = process.env) {
  return primaryKeyBytes(env) !== null || sources(env).length > 0;
}

/** True when secrets are protected by a derived key rather than INTEGRATION_SECRET_KEY. */
export function usesFallbackKey(env: NodeJS.ProcessEnv = process.env) {
  return primaryKeyBytes(env) === null && sources(env).length > 0;
}

const NOT_CONFIGURED = "The server has no encryption key for saved secrets. Add INTEGRATION_SECRET_KEY (openssl rand -base64 32) to the server environment and redeploy.";

export async function encryptSecret(plain: string, env: NodeJS.ProcessEnv = process.env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const primary = primaryKeyBytes(env);
  if (primary) {
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(primary), enc.encode(plain));
    return `v1.${b64(iv)}.${b64(ct)}`;
  }
  const source = sources(env)[0];
  if (!source) throw new Error(NOT_CONFIGURED);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(derive(source.value)), enc.encode(plain));
  return `d1.${source.tag}.${b64(iv)}.${b64(ct)}`;
}

const UNREADABLE = "A saved secret can no longer be read because the server's keys changed. Enter it again and save.";

export async function decryptSecret(payload: string, env: NodeJS.ProcessEnv = process.env) {
  const parts = payload.split(".");
  let raw: Uint8Array | null = null;
  let iv: string | undefined;
  let ct: string | undefined;
  if (parts[0] === "v1" && parts.length === 3) {
    [, iv, ct] = parts;
    raw = primaryKeyBytes(env);
    if (!raw) throw new Error(UNREADABLE);
  } else if (parts[0] === "d1" && parts.length === 4) {
    const tag = parts[1];
    [, , iv, ct] = parts;
    const source = sources(env).find((s) => s.tag === tag);
    if (!source) throw new Error(UNREADABLE);
    raw = derive(source.value);
  } else {
    throw new Error("Stored secret has an unknown format.");
  }
  try {
    const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(iv!, "base64") }, await importKey(raw), Buffer.from(ct!, "base64"));
    return dec.decode(out);
  } catch {
    throw new Error(UNREADABLE);
  }
}
