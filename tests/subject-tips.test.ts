import { describe, expect, it } from "vitest";
import { analyzeSubject, detectMergeSyntax, mergeField } from "@/lib/email/subject-tips";

describe("subject tips", () => {
  it("rewards a clear, personalised subject with distinct preview text", () => {
    const r = analyzeSubject("{{first_name}}, your winter coat is 30% off", "Free returns and delivery in two days, this week only.");
    expect(r.score).toBeGreaterThanOrEqual(90);
    expect(r.tips.some((t) => /Personalised/.test(t.text))).toBe(true);
  });
  it("flags caps, spam phrases, repeated punctuation and fake replies", () => {
    const r = analyzeSubject("RE: ACT NOW!!! Earn money fast", "");
    const text = r.tips.map((t) => t.text).join(" ");
    expect(text).toMatch(/ALL CAPS/);
    expect(text).toMatch(/spam filters/);
    expect(text).toMatch(/one ! or \?/);
    expect(text).toMatch(/Re: or Fwd:/);
    expect(text).toMatch(/No preview text/);
    expect(r.score).toBeLessThan(50);
  });
  it("notices preview text that repeats the subject", () => {
    const r = analyzeSubject("Spring collection has arrived", "Spring collection has arrived in stores and online today");
    expect(r.tips.some((t) => t.field === "preheader" && /repeats/.test(t.text))).toBe(true);
  });
  it("matches the email's personalisation syntax", () => {
    expect(detectMergeSyntax("<p>Hi %%FirstName%%</p>")).toBe("ampscript");
    expect(detectMergeSyntax("<p>Hi *|FNAME|*</p>")).toBe("pipes");
    expect(detectMergeSyntax("<p>Hi {{first_name}}</p>")).toBe("braces");
    expect(mergeField("FirstName", "ampscript")).toBe("%%FirstName%%");
    expect(mergeField("first name", "pipes")).toBe("*|FIRST_NAME|*");
  });
});
