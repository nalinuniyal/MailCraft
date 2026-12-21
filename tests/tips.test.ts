import { describe, expect, it } from "vitest";
import { emailTips } from "@/lib/email/tips";
import { DESIGN_PRESETS } from "@/lib/builder/blocks";
import { renderDesign } from "@/lib/builder/render";

const ids = (html: string, meta = {}) => emailTips(html, meta).map((t) => t.id);

describe("emailTips", () => {
  it("flags common problems in hand-written HTML", () => {
    const html = `<html><body><table width="800"><tr><td><img src="https://x/a.png"><a href="#" style="padding:10px;display:inline-block;background:#00f">Click here</a></td></tr></table></body></html>`;
    const t = ids(html, { subject: "x".repeat(70) });
    for (const id of ["width", "responsive", "dark-mode", "bulletproof", "presentation", "img-width", "alt", "lang", "link-text", "subject-long", "preheader", "unsubscribe"]) expect(t).toContain(id);
  });
  it("is quiet for a well-built email", () => {
    const html = `<!DOCTYPE html><html lang="en"><head><meta name="color-scheme" content="light dark"><style>@media (max-width:480px){.c{width:100%!important}} @media (prefers-color-scheme: dark){body{background:#000}}</style></head><body><div style="display:none">Preview text for this email here</div><!--[if mso]><table role="presentation" width="600"><tr><td><![endif]--><table role="presentation" width="600"><tr><td style="font-family:Arial, sans-serif;font-size:16px"><img src="https://x/a.png" width="600" alt="Hero" style="display:block">${"Some words here. ".repeat(20)}<a href="https://x">Manage preferences or unsubscribe</a></td></tr></table><!--[if mso]></td></tr></table><![endif]--></body></html>`;
    expect(ids(html, { subject: "Short subject" })).toEqual([]);
  });
  it("builder presets get few development tips", () => {
    for (const p of DESIGN_PRESETS) {
      const tips = emailTips(renderDesign(p.build(), { title: p.name })).filter((t) => t.area === "development");
      expect(tips.map((t) => t.id), p.id).toEqual([]);
    }
  });
});
