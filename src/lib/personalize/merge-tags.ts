import { makeLineIndex } from "@/lib/email/parse";
import type { Issue } from "@/lib/email/types";

/**
 * Generic merge tags, as used by most email platforms:
 *   {{ first_name }}  {{ first_name | default: "there" }}   (Liquid / Handlebars style)
 *   *|FNAME|*                                               (Mailchimp style)
 * Logic tags ({% if %}, {{#if}}) are recognised but never executed: Sendable
 * previews with sample data, it does not run your platform's template engine.
 */
export type MergeTagDraft = Omit<Issue, "id" | "source">;

export interface MergeTag {
  raw: string;
  name: string;
  fallback?: string;
  style: "braces" | "pipes";
  index: number;
}

const BRACES = /\{\{\s*([A-Za-z_][\w.]*)\s*(?:\|\s*default\s*:\s*(?:"([^"]*)"|'([^']*)'|(?:&quot;)(.*?)(?:&quot;)))?\s*\}\}/g;
const PIPES = /\*\|([A-Z0-9_:]+)\|\*/g;
const LOGIC = /\{%[\s\S]*?%\}|\{\{\s*[#/^][\s\S]*?\}\}/g;

export function findMergeTags(source: string): MergeTag[] {
  const out: MergeTag[] = [];
  for (const m of source.matchAll(BRACES)) out.push({ raw: m[0], name: m[1], fallback: m[2] ?? m[3] ?? m[4], style: "braces", index: m.index! });
  for (const m of source.matchAll(PIPES)) out.push({ raw: m[0], name: m[1], style: "pipes", index: m.index! });
  return out.sort((a, b) => a.index - b.index);
}

export function countLogicTags(source: string) {
  return [...source.matchAll(LOGIC)].length;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface MergePreview {
  html: string;
  filled: string[];
  usedFallback: string[];
  missing: string[];
  logicTags: number;
}

/** Fills merge tags from sample data. Values are HTML-escaped. Logic tags are left as they are. */
export function renderMergePreview(source: string, data: Record<string, string>): MergePreview {
  const lookup = new Map(Object.entries(data).map(([k, v]) => [k.toLowerCase(), v]));
  const filled = new Set<string>(), usedFallback = new Set<string>(), missing = new Set<string>();
  const value = (name: string, fallback?: string) => {
    const v = lookup.get(name.toLowerCase());
    if (v !== undefined && v !== "") return filled.add(name), esc(v);
    if (fallback !== undefined) return usedFallback.add(name), esc(fallback.replace(/&quot;/g, '"'));
    missing.add(name);
    return null;
  };
  let html = source.replace(BRACES, (whole, name: string, a?: string, b?: string, c?: string) => value(name, a ?? b ?? c) ?? whole);
  html = html.replace(PIPES, (whole, name: string) => value(name) ?? whole);
  return { html, filled: [...filled], usedFallback: [...usedFallback], missing: [...missing], logicTags: countLogicTags(source) };
}

/** Static checks for merge tags. */
export function lintMergeTags(source: string): MergeTagDraft[] {
  if (!/\{\{|\{%|\*\|/.test(source)) return [];
  const pos = makeLineIndex(source);
  const issues: MergeTagDraft[] = [];
  const at = (i: number) => pos(i);

  // Unclosed {{ or {%
  for (const m of source.matchAll(/\{\{(?![^{}]*\}\})|\{%(?![\s\S]*?%\})/g)) {
    const { line, column } = at(m.index!);
    issues.push({
      ruleId: "merge-tag-unclosed", category: "personalization", severity: "high", line, column,
      title: m[0] === "{{" ? "Merge tag is not closed with }}" : "Logic tag is not closed with %}",
      description: "An opening tag has no matching closing tag, so the platform will show it as text or fail to send.",
      whyItMatters: "Subscribers see raw template code instead of their name or content.",
      recommendation: m[0] === "{{" ? "Close the tag with }}." : "Close the tag with %}.",
    });
  }

  // Smart quotes inside tags
  for (const m of source.matchAll(/\{\{[^{}]*[“”‘’][^{}]*\}\}|\{%[^%]*[“”‘’][^%]*%\}/g)) {
    const { line, column } = at(m.index!);
    issues.push({
      ruleId: "merge-tag-smart-quotes", category: "personalization", severity: "high", line, column,
      title: "Curly quotes inside a template tag",
      description: "Template engines need straight quotes (\" or '). Curly quotes usually come from pasting out of a word processor.",
      whyItMatters: "The tag fails to parse, so the email errors or shows code.",
      recommendation: "Replace “ ” ‘ ’ with straight quotes.",
    });
  }

  // Greeting-style tags without a fallback
  for (const t of findMergeTags(source)) {
    if (t.style === "braces" && t.fallback === undefined && /name/i.test(t.name)) {
      const { line, column } = at(t.index);
      issues.push({
        ruleId: "merge-tag-no-fallback", category: "personalization", severity: "low", line, column,
        title: `“${t.name}” has no fallback`,
        description: `If a subscriber has no ${t.name}, this shows as blank (for example “Hi ,”).`,
        whyItMatters: "Empty greetings look broken and reduce trust.",
        recommendation: `Add a default, for example {{ ${t.name} | default: "there" }}.`,
        suggestedCode: `{{ ${t.name} | default: "there" }}`,
      });
    }
  }

  // {% if %} / {% endif %} balance (Liquid) and {{#if}} / {{/if}} (Handlebars)
  const opens = [...source.matchAll(/\{%-?\s*(if|unless|for|case)\b/g)].length;
  const closes = [...source.matchAll(/\{%-?\s*end(if|unless|for|case)\b/g)].length;
  const hOpens = [...source.matchAll(/\{\{\s*#(if|unless|each|with)\b/g)].length;
  const hCloses = [...source.matchAll(/\{\{\s*\/(if|unless|each|with)\b/g)].length;
  if (opens !== closes || hOpens !== hCloses) {
    issues.push({
      ruleId: "merge-logic-unbalanced", category: "personalization", severity: "high", line: 1,
      title: "Conditional or loop blocks are not balanced",
      description: `Found ${opens + hOpens} opening and ${closes + hCloses} closing logic tags.`,
      whyItMatters: "Unbalanced blocks usually stop the email from rendering on the sending platform.",
      recommendation: "Make sure every if/for/each has a matching end tag.",
    });
  }
  return issues;
}

export const DEFAULT_SAMPLE_DATA: Record<string, string> = {
  first_name: "Alex",
  last_name: "Morgan",
  email: "alex.morgan@example.com",
  company: "Northwind Inc.",
  city: "Bristol",
  unsubscribe_url: "https://example.com/unsubscribe",
  preferences_url: "https://example.com/preferences",
  FNAME: "Alex",
  LNAME: "Morgan",
};
