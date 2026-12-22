import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, isSecretKeyConfigured, usesFallbackKey } from "@/lib/crypto/secret";

const KEY = Buffer.alloc(32, 7).toString("base64");
const AI = { GROQ_API_KEY: "gsk_test_0123456789abcdefghijklmnop" } as unknown as NodeJS.ProcessEnv;

describe("secret encryption", () => {
  it("uses INTEGRATION_SECRET_KEY when set", async () => {
    const env = { INTEGRATION_SECRET_KEY: KEY, ...AI } as unknown as NodeJS.ProcessEnv;
    const s = await encryptSecret("hunter2", env);
    expect(s.startsWith("v1.")).toBe(true);
    expect(await decryptSecret(s, env)).toBe("hunter2");
    expect(usesFallbackKey(env)).toBe(false);
  });

  it("falls back to a key derived from a server secret", async () => {
    expect(isSecretKeyConfigured(AI)).toBe(true);
    expect(usesFallbackKey(AI)).toBe(true);
    const s = await encryptSecret("app-password", AI);
    expect(s.startsWith("d1.")).toBe(true);
    expect(s).not.toContain("GROQ");
    expect(await decryptSecret(s, AI)).toBe("app-password");
  });

  it("still reads fallback secrets after INTEGRATION_SECRET_KEY is added later", async () => {
    const s = await encryptSecret("x", AI);
    expect(await decryptSecret(s, { ...AI, INTEGRATION_SECRET_KEY: KEY } as unknown as NodeJS.ProcessEnv)).toBe("x");
  });

  it("reads a fallback secret even if another source is added first in the list", async () => {
    const s = await encryptSecret("y", AI);
    const env = { ...AI, GEMINI_API_KEY: "AIza_test_0123456789abcdefghij" } as unknown as NodeJS.ProcessEnv;
    expect(await decryptSecret(s, env)).toBe("y");
  });

  it("gives a clear message when the source key changed", async () => {
    const s = await encryptSecret("z", AI);
    await expect(decryptSecret(s, { GROQ_API_KEY: "gsk_other_0123456789abcdefghijkl" } as unknown as NodeJS.ProcessEnv)).rejects.toThrow(/Enter it again/);
  });

  it("is not configured with no secrets at all", async () => {
    expect(isSecretKeyConfigured({} as unknown as NodeJS.ProcessEnv)).toBe(false);
    await expect(encryptSecret("a", {} as unknown as NodeJS.ProcessEnv)).rejects.toThrow(/INTEGRATION_SECRET_KEY/);
  });
});
