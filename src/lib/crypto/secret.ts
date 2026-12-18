import "server-only";

/**
 * AES-256-GCM encryption for third-party secrets stored in the database.
 * Key: INTEGRATION_SECRET_KEY, 32 random bytes in base64 (`openssl rand -base64 32`).
 * Format: v1.<iv base64>.<ciphertext+tag base64>
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(bytes: ArrayBuffer | Uint8Array) {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString("base64");
}

export function isSecretKeyConfigured(env: NodeJS.ProcessEnv = process.env) {
  try {
    return Buffer.from(env.INTEGRATION_SECRET_KEY ?? "", "base64").length === 32;
  } catch {
    return false;
  }
}

async function key(env: NodeJS.ProcessEnv) {
  const raw = Buffer.from(env.INTEGRATION_SECRET_KEY ?? "", "base64");
  if (raw.length !== 32) throw new Error("INTEGRATION_SECRET_KEY must be 32 bytes, base64-encoded. Generate one with: openssl rand -base64 32");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(plain: string, env: NodeJS.ProcessEnv = process.env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(env), enc.encode(plain));
  return `v1.${b64(iv)}.${b64(ct)}`;
}

export async function decryptSecret(payload: string, env: NodeJS.ProcessEnv = process.env) {
  const [v, iv, ct] = payload.split(".");
  if (v !== "v1" || !iv || !ct) throw new Error("Stored secret has an unknown format.");
  const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(iv, "base64") }, await key(env), Buffer.from(ct, "base64"));
  return dec.decode(out);
}
