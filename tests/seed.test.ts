import { describe, expect, it } from "vitest";
import { TEMPLATES, CATEGORIES } from "../scripts/seed/templates.mjs";
import { COMPONENTS } from "../scripts/seed/components.mjs";
import { validateEmail } from "@/lib/email/validate";

type T = { slug: string; name: string; category: string; html: string };
type C = { slug: string; html: string };

describe("seed data", () => {
  it("has 11 categories and every template uses one", () => {
    expect(CATEGORIES).toHaveLength(11);
    for (const t of TEMPLATES as T[]) expect(CATEGORIES.map((c: { slug: string }) => c.slug)).toContain(t.category);
  });

  it.each((TEMPLATES as T[]).map((t) => [t.slug, t] as const))("template %s has no critical or high validation issues", (_slug, t) => {
    const issues = validateEmail(t.html).filter((i) => i.severity === "critical" || i.severity === "high");
    expect(issues.map((i) => `${i.ruleId}: ${i.title} (L${i.line})`)).toEqual([]);
  });

  it("component placeholders are well formed", () => {
    for (const c of COMPONENTS as C[]) {
      const opens = c.html.match(/\{\{/g)?.length ?? 0;
      const valid = c.html.match(/\{\{[a-z0-9_]+\|[^{}]*\}\}/g)?.length ?? 0;
      expect({ slug: c.slug, valid }).toEqual({ slug: c.slug, valid: opens });
    }
  });
});

import { parsePlaceholders, fillPlaceholders } from "@/lib/library/placeholders";

describe("component placeholders", () => {
  const html = `<a href="{{url|https://example.com}}" style="color:{{text_color|#ffffff}}; width:{{width|220}}px">{{label|Get started}}</a><b>{{label|ignored}}</b>`;
  it("parses unique keys with kinds", () => {
    expect(parsePlaceholders(html).map((p) => [p.key, p.kind, p.defaultValue])).toEqual([
      ["url", "url", "https://example.com"],
      ["text_color", "color", "#ffffff"],
      ["width", "number", "220"],
      ["label", "text", "Get started"],
    ]);
  });
  it("fills values, falls back to defaults and escapes markup", () => {
    const out = fillPlaceholders(html, { label: `<script>x</script> & "more"` });
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain("&lt;script&gt;x&lt;/script&gt; &amp; &quot;more&quot;");
    expect(out).not.toContain("{{");
  });
});

import { lintMergeTags, renderMergePreview, findMergeTags } from "@/lib/personalize/merge-tags";
import { PERSONALIZATION_SNIPPETS } from "@/lib/personalize/snippets";
import { validateEmail as validate } from "@/lib/email/validate";

describe("merge tags", () => {
  const ids = (s: string) => lintMergeTags(s).map((i) => i.ruleId);
  it("finds brace and pipe tags with fallbacks", () => {
    const tags = findMergeTags(`Hi {{ first_name | default: "there" }} *|FNAME|* {{company}}`);
    expect(tags.map((t) => [t.name, t.fallback ?? null])).toEqual([["first_name", "there"], ["FNAME", null], ["company", null]]);
  });
  it("fills from sample data, uses fallbacks, escapes values and leaves logic alone", () => {
    const r = renderMergePreview(`<p>Hi {{ first_name | default: "there" }}, {{ company }} {{ city }}</p>{% if x %}y{% endif %}`, { company: "A <b>", city: "" });
    expect(r.html).toBe(`<p>Hi there, A &lt;b&gt; {{ city }}</p>{% if x %}y{% endif %}`);
    expect(r.usedFallback).toEqual(["first_name"]);
    expect(r.missing).toEqual(["city"]);
    expect(r.logicTags).toBe(2);
  });
  it("flags unclosed tags, curly quotes, missing fallbacks and unbalanced blocks", () => {
    expect(ids(`<p>{{ first_name </p>`)).toContain("merge-tag-unclosed");
    expect(ids(`{{ x | default: “y” }}`)).toContain("merge-tag-smart-quotes");
    expect(ids(`Hi {{ first_name }}`)).toContain("merge-tag-no-fallback");
    expect(ids(`{% if a %}x`)).toContain("merge-logic-unbalanced");
    expect(ids(`{{#if a}}x`)).toContain("merge-logic-unbalanced");
  });
  it("reports correct line numbers", () => {
    expect(lintMergeTags(`<p>a</p>\n<p>b</p>\n<p>{{ name </p>`)[0].line).toBe(3);
  });
  it("is part of email validation", () => {
    expect(validate(`<!DOCTYPE html><html lang="en"><head><title>x</title></head><body>{% if a %}</body></html>`).some((i) => i.category === "personalization")).toBe(true);
  });
  it.each(PERSONALIZATION_SNIPPETS.map((s) => [s.id, s.code] as const))("snippet %s passes the linter", (_id, code) => {
    expect(lintMergeTags(code).filter((i) => i.severity !== "low").map((i) => i.ruleId)).toEqual([]);
  });
});
