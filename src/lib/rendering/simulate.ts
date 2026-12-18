import * as csstree from "css-tree";
import { getFeature } from "@/lib/email/caniemail";
import { propertySlug } from "@/lib/email/compat";
import { GMAIL_CLIP_BYTES } from "@/lib/email/limits";
import { byteLength } from "@/lib/utils";
import type { EmailClient } from "./clients";

type Level = "y" | "a" | "n" | "u";
const levelCache = new Map<string, Level>();

/** Can I Email support for one feature in one client (latest tested version that applies). */
export function supportLevel(slug: string, client: EmailClient): Level {
  const key = `${client.id}:${slug}`;
  const hit = levelCache.get(key);
  if (hit) return hit;
  const versions = getFeature(slug)?.stats?.[client.family]?.[client.platform] ?? {};
  const keys = Object.keys(versions).filter((k) => !client.versionFilter || client.versionFilter(k)).sort();
  const raw = keys.length ? versions[keys[keys.length - 1]] : "";
  const c = raw.trim().charAt(0);
  const level: Level = c === "y" || c === "a" || c === "n" ? c : "u";
  levelCache.set(key, level);
  return level;
}

export interface RemovedFeature {
  slug: string;
  title: string;
  count: number;
}

export interface SimulationResult {
  html: string;
  removed: RemovedFeature[];
  notes: string[];
}

class Removals {
  map = new Map<string, RemovedFeature>();
  add(slug: string) {
    const r = this.map.get(slug) ?? { slug, title: getFeature(slug)?.title ?? slug, count: 0 };
    r.count++;
    this.map.set(slug, r);
  }
  list() {
    return [...this.map.values()].sort((a, b) => b.count - a.count);
  }
}

/* ---------- colours (for partial dark-mode inversion) ---------- */

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", red: "#ff0000", blue: "#0000ff", green: "#008000", gray: "#808080", grey: "#808080", silver: "#c0c0c0", navy: "#000080", yellow: "#ffff00", orange: "#ffa500", purple: "#800080", maroon: "#800000", teal: "#008080", whitesmoke: "#f5f5f5", lightgray: "#d3d3d3", lightgrey: "#d3d3d3", darkgray: "#a9a9a9", darkgrey: "#a9a9a9" };

function parseColor(v: string): [number, number, number, number] | null {
  const s = v.trim().toLowerCase();
  const hex = NAMED[s] ?? s;
  let m = /^#([0-9a-f]{3})$/.exec(hex);
  if (m) return [...m[1].split("").map((c) => parseInt(c + c, 16)), 1] as [number, number, number, number];
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(hex);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), m[2] ? parseInt(m[2], 16) / 255 : 1];
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
  if (m) return [+m[1], +m[2], +m[3], m[4] ? (m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4]) : 1];
  return null;
}

function toHsl([r, g, b]: number[]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hsl(h: number, s: number, l: number, a = 1) {
  return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%${a < 1 ? ` / ${a}` : ""})`;
}

/** Darkens light backgrounds; lightens dark text. A documented approximation of "partial invert" dark modes. */
export function invertForDark(value: string, role: "background" | "text"): string {
  const c = parseColor(value);
  if (!c) return value;
  const [h, s, l] = toHsl(c);
  if (role === "background" && l > 0.55) return hsl(h, s * 0.6, 0.1 + (1 - l) * 0.4, c[3]);
  if (role === "text" && l < 0.5) return hsl(h, s * 0.7, 0.9 - l * 0.35, c[3]);
  return value;
}

const COLOR_TOKEN = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black|whitesmoke|lightgr[ae]y|silver|gr[ae]y|darkgr[ae]y|navy)\b/gi;

function invertDeclaration(prop: string, value: string): string {
  const p = prop.toLowerCase();
  const role = /^background/.test(p) ? "background" : /^(color|border(-\w+)*-color|border(-\w+)?|outline-color)$/.test(p) ? "text" : null;
  if (!role) return value;
  return value.replace(COLOR_TOKEN, (t) => invertForDark(t, role));
}

/* ---------- CSS processing ---------- */

function processCss(css: string, kind: "stylesheet" | "inline", client: EmailClient, removed: Removals, partialDark: boolean): string {
  let ast: csstree.CssNode;
  try {
    ast = csstree.parse(css, kind === "inline" ? { context: "declarationList", parseValue: false } : { parseValue: false, parseAtrulePrelude: true });
  } catch {
    return css;
  }
  const mediaLevel = supportLevel("css-at-media", client);
  const pcsLevel = supportLevel("css-at-media-prefers-color-scheme", client);
  csstree.walk(ast, {
    enter(node: csstree.CssNode, item: csstree.ListItem<csstree.CssNode>, list: csstree.List<csstree.CssNode>) {
      if (!list || !item) return;
      if (node.type === "Atrule" && node.name.toLowerCase() === "media") {
        const prelude = node.prelude ? csstree.generate(node.prelude) : "";
        if (mediaLevel === "n") return void (list.remove(item), removed.add("css-at-media"));
        if (/prefers-color-scheme/i.test(prelude) && pcsLevel === "n") return void (list.remove(item), removed.add("css-at-media-prefers-color-scheme"));
      }
      if (node.type === "Declaration") {
        const slug = propertySlug(node.property.toLowerCase());
        if (slug && supportLevel(slug, client) === "n") return void (list.remove(item), removed.add(slug));
        if (partialDark && node.value.type === "Raw") node.value.value = invertDeclaration(node.property, node.value.value);
      }
    },
  });
  return csstree.generate(ast);
}

/* ---------- HTML-level behaviours ---------- */

export function resolveMsoConditionals(html: string) {
  // Show content targeted at Outlook (<!--[if mso]>...) and hide "not mso" blocks, as Outlook for Windows does.
  let out = html.replace(/<!--\[if\s+(?:[^\]]*\bmso\b[^\]]*|gte?\s+mso\s+\d+|lte?\s+mso\s+\d+)\]>([\s\S]*?)<!\[endif\]-->/gi, (m, inner: string) => (/\[if\s+!mso/i.test(m) ? m : inner));
  out = out.replace(/<!--\[if\s+!mso\]>\s*<!-->([\s\S]*?)<!--\s*<!\[endif\]-->/gi, "");
  return out;
}

export function gmailClip(html: string): { html: string; clipped: boolean } {
  if (byteLength(html) <= GMAIL_CLIP_BYTES) return { html, clipped: false };
  const enc = new TextEncoder().encode(html);
  return {
    html: new TextDecoder().decode(enc.slice(0, GMAIL_CLIP_BYTES)) + `<div style="font:13px Arial,sans-serif;color:#5f6368;padding:16px">[Message clipped]&nbsp; <u>View entire message</u></div>`,
    clipped: true,
  };
}

/** Applies one client's documented behaviour to the email HTML. */
export function simulateClient(source: string, client: EmailClient, opts: { dark: boolean }): SimulationResult {
  const removed = new Removals();
  const notes: string[] = [];
  const partialDark = opts.dark && client.dark === "partial";
  let html = source;

  if (client.mso) {
    html = resolveMsoConditionals(html);
    notes.push("Outlook-only conditional content is shown and non-Outlook content is hidden.");
  }

  // External stylesheets
  if (supportLevel("html-link", client) === "n") {
    html = html.replace(/<link\b[^>]*rel=["']?stylesheet[^>]*>/gi, () => (removed.add("html-link"), ""));
  }

  // <style> elements
  const styleLevel = supportLevel("html-style", client);
  const bodyStart = html.search(/<body[\s>]/i);
  html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (whole, attrs: string, css: string, offset: number) => {
    if (styleLevel === "n") return removed.add("html-style"), "";
    if (client.gmail && bodyStart !== -1 && offset > bodyStart) {
      notes.push("Gmail ignores <style> inside <body>; that block was removed.");
      return removed.add("html-style"), "";
    }
    if (client.gmail && byteLength(css) > 16 * 1024) {
      notes.push("Gmail drops a <style> block larger than 16 KB; that block was removed.");
      return removed.add("html-style"), "";
    }
    return `<style${attrs}>${processCss(css, "stylesheet", client, removed, partialDark)}</style>`;
  });

  // Inline styles
  html = html.replace(/\sstyle=("([^"]*)"|'([^']*)')/gi, (whole, _q: string, dq?: string, sq?: string) => {
    const css = (dq ?? sq ?? "").replace(/&quot;/g, '"');
    const next = processCss(css, "inline", client, removed, partialDark).replace(/"/g, "&quot;");
    return ` style="${next}"`;
  });

  if (partialDark) {
    html = html.replace(/\s(bgcolor|color)=("([^"]*)"|'([^']*)'|([#\w]+))/gi, (whole, name: string, _v: string, a?: string, b?: string, c?: string) => {
      const value = a ?? b ?? c ?? "";
      return ` ${name}="${invertForDark(value, name.toLowerCase() === "bgcolor" ? "background" : "text")}"`;
    });
  }

  if (client.gmail) {
    const clip = gmailClip(html);
    html = clip.html;
    if (clip.clipped) notes.push(`Gmail clips messages over ~102 KB. This email is ${(byteLength(source) / 1024).toFixed(1)} KB.`);
  }

  const list = removed.list();
  if (list.length) notes.push(`Removed ${list.reduce((n, r) => n + r.count, 0)} CSS item(s) this client does not support, according to Can I Email.`);
  return { html, removed: list, notes: [...new Set(notes)] };
}
