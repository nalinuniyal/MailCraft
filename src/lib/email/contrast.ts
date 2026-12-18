import { scanHtml, attr, VOID_ELEMENTS } from "./parse";
import type { Issue } from "./types";

/** WCAG colour-contrast check for text colours set inline, against the nearest declared background. */
type RGB = [number, number, number];

const NAMED: Record<string, RGB> = { white: [255, 255, 255], black: [0, 0, 0], red: [255, 0, 0], gray: [128, 128, 128], grey: [128, 128, 128], silver: [192, 192, 192], navy: [0, 0, 128], blue: [0, 0, 255], green: [0, 128, 0], yellow: [255, 255, 0], orange: [255, 165, 0] };

export function parseRgb(v: string | null | undefined): RGB | null {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  if (NAMED[s]) return NAMED[s];
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return m[1].split("").map((c) => parseInt(c + c, 16)) as RGB;
  m = /^#([0-9a-f]{6})/.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as RGB;
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(s);
  if (m) return [+m[1], +m[2], +m[3]];
  return null;
}

function luminance([r, g, b]: RGB) {
  const ch = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrastRatio(a: RGB, b: RGB) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function styleProp(style: string, prop: string) {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;!]+)`, "i").exec(style);
  return m?.[1].trim();
}

export function checkContrast(html: string): Issue[] {
  const scan = scanHtml(html);
  const stack: { name: string; bg: RGB | null; hidden: boolean }[] = [];
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const currentBg = (): RGB => { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].bg) return stack[i].bg!; return [255, 255, 255]; };

  scan.tags.forEach((t, i) => {
    if (t.kind === "close") {
      const idx = stack.map((s) => s.name).lastIndexOf(t.name);
      if (idx !== -1) stack.length = idx;
      return;
    }
    const style = attr(t, "style") ?? "";
    const bgRaw = styleProp(style, "background-color") ?? styleProp(style, "background")?.split(/\s+/).find((p) => parseRgb(p)) ?? attr(t, "bgcolor");
    const bg = parseRgb(bgRaw);
    // Hidden preheaders and spacer text often match the background on purpose.
    const hidden = stack.some((s) => s.hidden) || /display\s*:\s*none|max-height\s*:\s*0|mso-hide\s*:\s*all|visibility\s*:\s*hidden/i.test(style) || (parseFloat(styleProp(style, "font-size") ?? "") || 16) <= 2;
    const fg = parseRgb(styleProp(style, "color") ?? (t.name === "font" ? attr(t, "color") : null));
    // Only elements with their own text: a wrapper whose text is all inside a re-coloured child is fine.
    const ownText = html.slice(t.end, scan.tags[i + 1]?.start ?? html.length).replace(/&nbsp;|&#\d+;|\s/g, "");
    if (fg && !hidden && ownText) {
      const against = bg ?? currentBg();
      const ratio = contrastRatio(fg, against);
      const size = parseFloat(styleProp(style, "font-size") ?? "") || 16;
      const bold = /bold|[6-9]00/.test(styleProp(style, "font-weight") ?? "");
      const large = size >= 24 || (bold && size >= 18.66);
      const need = large ? 3 : 4.5;
      const key = `${fg.join()}|${against.join()}|${large}`;
      if (ratio < need && !seen.has(key)) {
        seen.add(key);
        const hex = (c: RGB) => `#${c.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
        issues.push({
          id: `contrast-${issues.length}`, ruleId: "low-contrast", category: "accessibility", severity: ratio < 3 ? "high" : "medium", source: "rule", line: t.line,
          title: `Low colour contrast (${ratio.toFixed(1)}:1)`,
          description: `Text ${hex(fg)} on ${hex(against)} has a contrast ratio of ${ratio.toFixed(2)}:1. WCAG AA needs ${need}:1 for ${large ? "large" : "normal"} text.`,
          whyItMatters: "Low-contrast text is hard to read for many people, on small screens and in bright light.",
          recommendation: "Darken the text or lighten the background until the ratio meets WCAG AA.",
        });
      }
    }
    if (!VOID_ELEMENTS.has(t.name) && !t.selfClosing) stack.push({ name: t.name, bg, hidden });
  });
  return issues;
}
