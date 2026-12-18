import { describe, expect, it } from "vitest";
import { simulateClient, supportLevel, invertForDark, resolveMsoConditionals } from "@/lib/rendering/simulate";
import { getClient, EMAIL_CLIENTS } from "@/lib/rendering/clients";
import { buildPreviewDocument } from "@/lib/rendering/preview";

const client = (id: string) => getClient(id)!;

describe("client simulation", () => {
  it("every client maps to Can I Email data", () => {
    for (const c of EMAIL_CLIENTS) expect(supportLevel("css-padding", c), c.id).not.toBe("u");
  });
  it("removes CSS a client does not support and keeps the rest", () => {
    const html = `<div style="border-radius:8px;color:#111;display:flex">x</div>`;
    const outlook = simulateClient(html, client("outlook-windows"), { dark: false });
    expect(outlook.html).not.toMatch(/border-radius/);
    expect(outlook.html).toMatch(/color:#111/);
    expect(outlook.removed.map((r) => r.slug)).toContain("css-border-radius");
    const apple = simulateClient(html, client("apple-mail-ios"), { dark: false });
    expect(apple.html).toMatch(/border-radius/);
    expect(apple.removed).toEqual([]);
  });
  it("drops <style> entirely where it is unsupported and inside <body> for Gmail", () => {
    const html = `<html><head><style>.a{color:red}</style></head><body><style>.b{color:blue}</style><p class="a">x</p></body></html>`;
    expect(simulateClient(html, client("gmail-other"), { dark: false }).html).not.toMatch(/<style/);
    const gmail = simulateClient(html, client("gmail-web"), { dark: false }).html;
    expect(gmail).toMatch(/\.a\{color:red\}/);
    expect(gmail).not.toMatch(/\.b/);
  });
  it("removes prefers-color-scheme blocks where unsupported", () => {
    const html = `<style>@media (prefers-color-scheme: dark){.x{color:#fff}}p{color:#000}</style>`;
    expect(simulateClient(html, client("gmail-web"), { dark: false }).html).not.toMatch(/prefers-color-scheme/);
    expect(simulateClient(html, client("apple-mail-macos"), { dark: false }).html).toMatch(/prefers-color-scheme/);
  });
  it("resolves Outlook conditional comments only for classic Outlook", () => {
    const html = `<!--[if mso]><p>vml</p><![endif]--><!--[if !mso]><!--><p>modern</p><!--<![endif]-->`;
    expect(resolveMsoConditionals(html)).toBe("<p>vml</p>");
    expect(simulateClient(html, client("outlook-windows"), { dark: false }).html).toBe("<p>vml</p>");
    expect(simulateClient(html, client("apple-mail-ios"), { dark: false }).html).toBe(html);
  });
  it("partial dark mode darkens light backgrounds and lightens dark text", () => {
    expect(invertForDark("#ffffff", "background")).toMatch(/^hsl\(0 0% 10%\)$/);
    expect(invertForDark("#000", "text")).toMatch(/90%/);
    expect(invertForDark("#222222", "background")).toBe("#222222");
    const out = simulateClient(`<td bgcolor="#ffffff" style="color:#000000">x</td>`, client("gmail-android"), { dark: true }).html;
    expect(out).not.toMatch(/#ffffff|#000000/);
  });
  it("applies each client's dark behaviour in the preview document", () => {
    expect(buildPreviewDocument("<p>x</p>", { client: "gmail-ios", dark: true, blockRemoteImages: false }).darkApplied).toBe("full");
    expect(buildPreviewDocument("<p>x</p>", { client: "gmail-web", dark: true, blockRemoteImages: false }).darkApplied).toBe("none");
    expect(buildPreviewDocument("<p>x</p>", { client: "apple-mail-ios", dark: true, blockRemoteImages: false }).darkApplied).toBe("media");
    expect(buildPreviewDocument("<p>x</p>", { client: "none", dark: false, blockRemoteImages: false }).darkApplied).toBe("none");
  });
});
