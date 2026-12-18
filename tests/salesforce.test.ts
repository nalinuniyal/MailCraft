import { describe, expect, it, vi } from "vitest";
import { developerName, endAgentSession, getToken, normalizeMyDomain, sendAgentMessage, startAgentSession, upsertEmailTemplate, AGENT_API_BASE } from "@/lib/salesforce/client";
import { decryptSecret, encryptSecret, isSecretKeyConfigured } from "@/lib/crypto/secret";

const token = { accessToken: "tok", instanceUrl: "https://acme.my.salesforce.com" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("normalizeMyDomain", () => {
  it("accepts My Domain URLs and maps Lightning hosts", () => {
    expect(normalizeMyDomain("acme.my.salesforce.com/")).toBe("https://acme.my.salesforce.com");
    expect(normalizeMyDomain("https://acme.lightning.force.com/lightning/page/home")).toBe("https://acme.my.salesforce.com");
    expect(normalizeMyDomain("https://acme--uat.sandbox.my.salesforce.com")).toBe("https://acme--uat.sandbox.my.salesforce.com");
  });
  it("rejects non-Salesforce hosts and http", () => {
    expect(normalizeMyDomain("https://evil.example.com")).toBeNull();
    expect(normalizeMyDomain("http://acme.my.salesforce.com")).toBeNull();
    expect(normalizeMyDomain("https://salesforce.com.evil.io")).toBeNull();
  });
});

describe("developerName", () => {
  it("produces a valid API name", () => {
    expect(developerName("Black Friday — 50% off!")).toBe("Black_Friday_50_off");
    expect(developerName("2025 recap")).toBe("Email_2025_recap");
    expect(developerName("a".repeat(120))).toHaveLength(80);
  });
});

describe("Salesforce REST", () => {
  it("requests a client-credentials token", async () => {
    const f = vi.fn(async () => json({ access_token: "abc", instance_url: "https://acme.my.salesforce.com" }));
    const t = await getToken({ myDomainUrl: "https://acme.my.salesforce.com", clientId: "id", clientSecret: "s" }, f as unknown as typeof fetch);
    expect(t.accessToken).toBe("abc");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://acme.my.salesforce.com/services/oauth2/token");
    expect(String(init.body)).toContain("grant_type=client_credentials");
  });
  it("explains sign-in failures", async () => {
    const f = vi.fn(async () => json({ error: "invalid_client", error_description: "invalid client credentials" }, 400));
    await expect(getToken({ myDomainUrl: "https://a.my.salesforce.com", clientId: "x", clientSecret: "y" }, f as unknown as typeof fetch)).rejects.toThrow(/invalid client credentials/);
  });
  it("creates a template, then patches it, and recreates it if deleted", async () => {
    const create = vi.fn(async () => json({ id: "00X000000000001AAA", success: true }, 201));
    const r1 = await upsertEmailTemplate(token, { name: "Welcome", subject: "Hi", html: "<p>Hi</p>", text: "Hi", folderId: "00D000000000001" }, create as unknown as typeof fetch);
    expect(r1).toEqual({ id: "00X000000000001AAA", created: true });
    const body = JSON.parse(String((create.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).toMatchObject({ TemplateType: "custom", FolderId: "00D000000000001", HtmlValue: "<p>Hi</p>", Subject: "Hi" });
    expect(body.DeveloperName).toMatch(/^Welcome_[a-z0-9]+$/);

    const patch = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await upsertEmailTemplate(token, { name: "Welcome", subject: "Hi", html: "x", text: "x", folderId: "f", templateId: "00X000000000001AAA" }, patch as unknown as typeof fetch)).toEqual({ id: "00X000000000001AAA", created: false });
    expect((patch.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe("PATCH");

    const gone = vi.fn().mockResolvedValueOnce(json([{ errorCode: "NOT_FOUND", message: "gone" }], 404)).mockResolvedValueOnce(json({ id: "00X000000000002AAA", success: true }, 201));
    expect((await upsertEmailTemplate(token, { name: "W", subject: "", html: "x", text: "x", folderId: "f", templateId: "00X000000000001AAA" }, gone as unknown as typeof fetch)).created).toBe(true);
  });
});

describe("Agentforce Agent API", () => {
  it("starts a session, sends a message with a sequence id and ends it", async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(json({ sessionId: "s-1", messages: [{ type: "Inform", message: "Hi, how can I help?" }] }))
      .mockResolvedValueOnce(json({ messages: [{ type: "Inform", message: "Send it to the VIP segment." }] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const s = await startAgentSession(token, "https://acme.my.salesforce.com", "0XxAA0000000001", f as unknown as typeof fetch);
    expect(s).toEqual({ sessionId: "s-1", messages: ["Hi, how can I help?"] });
    const start = f.mock.calls[0] as [string, RequestInit];
    expect(start[0]).toBe(`${AGENT_API_BASE}/agents/0XxAA0000000001/sessions`);
    expect(JSON.parse(String(start[1].body))).toMatchObject({ instanceConfig: { endpoint: "https://acme.my.salesforce.com" }, bypassUser: true });

    expect(await sendAgentMessage(token, "s-1", 1, "Who should get this?", f as unknown as typeof fetch)).toEqual(["Send it to the VIP segment."]);
    expect(JSON.parse(String((f.mock.calls[1] as [string, RequestInit])[1].body))).toEqual({ message: { sequenceId: 1, type: "Text", text: "Who should get this?" } });

    await endAgentSession(token, "s-1", f as unknown as typeof fetch);
    expect((f.mock.calls[2] as [string, RequestInit])[1].method).toBe("DELETE");
  });
});

describe("secret encryption", () => {
  const env = { INTEGRATION_SECRET_KEY: Buffer.alloc(32, 7).toString("base64") } as unknown as NodeJS.ProcessEnv;
  it("round-trips and uses a fresh IV", async () => {
    const a = await encryptSecret("shh", env);
    const b = await encryptSecret("shh", env);
    expect(a).not.toBe(b);
    expect(await decryptSecret(a, env)).toBe("shh");
  });
  it("rejects a wrong key", async () => {
    const a = await encryptSecret("shh", env);
    await expect(decryptSecret(a, { INTEGRATION_SECRET_KEY: Buffer.alloc(32, 8).toString("base64") } as unknown as NodeJS.ProcessEnv)).rejects.toThrow();
    expect(isSecretKeyConfigured({} as NodeJS.ProcessEnv)).toBe(false);
  });
});
