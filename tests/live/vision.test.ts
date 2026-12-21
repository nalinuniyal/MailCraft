/* Live design import against the configured AI provider: LIVE_AI=1 npx vitest run tests/live */
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { setGlobalDispatcher, EnvHttpProxyAgent } from "undici";
import { callStructured } from "@/lib/ai/client";
import { GEN_DESIGN_JSON_SCHEMA, GenDesignSchema } from "@/lib/ai/design-gen";
import { IMPORT_BLOCKS_SYSTEM, IMPORT_HTML_JSON_SCHEMA, IMPORT_HTML_SYSTEM, ImportHtmlSchema } from "@/lib/ai/design-import";
import { emailTips } from "@/lib/email/tips";

const data = readFileSync("tests/fixtures/design.jpg").toString("base64");
const content = [{ type: "image" as const, mediaType: "image/jpeg" as const, data }, { type: "text" as const, text: "This image is the email design." }];

describe.skipIf(process.env.LIVE_AI !== "1")("live design import", () => {
  beforeAll(() => { if (process.env.HTTPS_PROXY) setGlobalDispatcher(new EnvHttpProxyAgent()); });
  it("blocks", async () => {
    const r = await callStructured({ task: "vision", system: IMPORT_BLOCKS_SYSTEM, messages: [{ role: "user", content: [...content, { type: "text", text: "Recreate it as blocks." }] }], jsonSchema: GEN_DESIGN_JSON_SCHEMA, schema: GenDesignSchema, effort: "medium", maxTokens: 8000 });
    console.log(JSON.stringify(r.data.blocks.map((b) => [b.type, b.title || b.text.slice(0, 40), b.label])));
    expect(JSON.stringify(r.data)).toMatch(/30% off/i);
  }, 240_000);
  it("html", async () => {
    const r = await callStructured({ task: "vision", system: IMPORT_HTML_SYSTEM, messages: [{ role: "user", content: [...content, { type: "text", text: "Write the HTML email." }] }], jsonSchema: IMPORT_HTML_JSON_SCHEMA, schema: ImportHtmlSchema, effort: "medium", maxTokens: 16000 });
    console.log(r.data.subject, r.data.html.length, emailTips(r.data.html).map((t) => t.id));
    expect(r.data.html).toMatch(/Shop the sale/i);
    expect(r.data.html).toMatch(/role="presentation"/);
  }, 240_000);
});
