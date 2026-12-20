import { describe, expect, it } from "vitest";
import { DESIGN_PRESETS, createBlock, BLOCK_META } from "@/lib/builder/blocks";
import { inlineMarkup, renderDesign, safeUrl } from "@/lib/builder/render";
import { validateEmail } from "@/lib/email/validate";
import type { Design } from "@/lib/builder/types";

describe("builder renderer", () => {
  it("escapes text and applies simple markup", () => {
    expect(inlineMarkup("<b>x</b> **bold** *it* [go](https://a.com)", "#000")[0]).toBe('&lt;b&gt;x&lt;/b&gt; <strong>bold</strong> <em>it</em> <a href="https://a.com" style="color:#000;text-decoration:underline;">go</a>');
  });
  it("neutralises dangerous URLs but keeps merge tags", () => {
    expect(safeUrl("javascript:alert(1)")).toBe("#");
    expect(safeUrl("data:text/html,x")).toBe("#");
    expect(safeUrl("{{ unsubscribe_url }}")).toBe("{{ unsubscribe_url }}");
    expect(safeUrl("https://x.com/?a=1&b=2")).toBe("https://x.com/?a=1&amp;b=2");
  });
  it("renders every block type", () => {
    const d: Design = { ...DESIGN_PRESETS[0].build(), blocks: BLOCK_META.map((m) => createBlock(m.type)) };
    const html = renderDesign(d);
    expect(html).toContain("<!--[if mso]>");
    expect(html).toContain("sb-col");
    expect(html).toContain("Unsubscribe");
  });
  it("produces emails with no critical or high validation issues", () => {
    for (const preset of DESIGN_PRESETS.slice(1)) {
      const issues = validateEmail(renderDesign(preset.build(), { title: preset.name }));
      const bad = issues.filter((i) => i.severity === "critical" || i.severity === "high");
      expect(bad, `${preset.id}: ${bad.map((b) => b.ruleId).join(", ")}`).toEqual([]);
    }
  });
});
