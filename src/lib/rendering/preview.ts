import { sanitizeEmailHtml, type SanitizeReport } from "@/lib/email/sanitize";
import { getClient, type DarkBehaviour } from "./clients";
import { simulateClient, type RemovedFeature } from "./simulate";

export interface PreviewOptions {
  /** An EMAIL_CLIENTS id, or "none" for plain browser rendering. */
  client: string;
  dark: boolean;
  blockRemoteImages: boolean;
}

export interface PreviewDocument {
  doc: string;
  notes: string[];
  report: SanitizeReport;
  removed: RemovedFeature[];
  /** The dark-mode behaviour actually applied ("none" when dark is off). */
  darkApplied: DarkBehaviour;
}

const INVERT_CSS = `html{filter:invert(1) hue-rotate(180deg)!important;background:#fff!important}
img,video,picture,[style*="background-image"],[background]{filter:invert(1) hue-rotate(180deg)!important}`;
const PARTIAL_BASE = `html,body{background-color:#1f1f1f;color:#e6e6e6}`;

export const VIEWPORTS = [
  { id: "desktop", label: "Desktop", width: 800 },
  { id: "tablet", label: "Tablet", width: 768 },
  { id: "mobile", label: "Mobile", width: 390 },
] as const;
export type ViewportId = (typeof VIEWPORTS)[number]["id"] | "custom";

/**
 * Builds the srcdoc for a sandboxed preview iframe:
 * client simulation → sanitize → inject CSP, link target and dark-mode CSS.
 */
export function buildPreviewDocument(source: string, opts: PreviewOptions): PreviewDocument {
  const client = opts.client === "none" ? undefined : getClient(opts.client);
  const notes: string[] = [];
  let html = source;
  let removed: RemovedFeature[] = [];
  if (client) {
    const sim = simulateClient(html, client, { dark: opts.dark });
    html = sim.html;
    removed = sim.removed;
    notes.push(...sim.notes);
  }
  const darkApplied: DarkBehaviour = !opts.dark ? "none" : client ? client.dark : "media";
  const { html: clean, report } = sanitizeEmailHtml(html);

  const img = opts.blockRemoteImages ? "img-src data: blob:;" : "img-src * data: blob:;";
  const csp = `default-src 'none'; style-src * 'unsafe-inline'; font-src * data:; ${img} media-src * data:; script-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'`;
  const simCss = darkApplied === "full" ? INVERT_CSS : darkApplied === "partial" ? PARTIAL_BASE : "";
  const head = [
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    `<base target="_blank">`,
    simCss ? `<style data-sendable-sim>${simCss}</style>` : "",
  ].join("");
  if (opts.dark && client?.dark === "none") notes.push(`${client.label} does not apply dark mode to email content, so it looks the same as light mode.`);
  if (darkApplied === "full") notes.push("Full colour inversion, as this client applies to emails. Exact colours vary by device.");
  if (darkApplied === "partial") notes.push("Partial inversion: light backgrounds darkened and dark text lightened. Exact colours vary by client.");
  if (opts.blockRemoteImages) notes.push("Remote images are blocked, as many clients do until the reader allows them.");

  let doc: string;
  if (/<head[^>]*>/i.test(clean)) doc = clean.replace(/<head([^>]*)>/i, `<head$1>${head}`);
  else if (/<html[^>]*>/i.test(clean)) doc = clean.replace(/<html([^>]*)>/i, `<html$1><head>${head}</head>`);
  else doc = `<!DOCTYPE html><html><head><meta charset="utf-8">${head}</head><body>${clean}</body></html>`;
  return { doc, notes, report, removed, darkApplied };
}
