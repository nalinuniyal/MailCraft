import "server-only";
import { fetchPublic } from "@/lib/email/link-check";

/**
 * Turns a non-Figma design link into a file the browser can read: a direct
 * image or PDF, a Google Drive / Dropbox / OneDrive share link, or a share page
 * (Adobe XD, Canva, Behance, Dribbble, Framer…) that publishes a preview image.
 */
export class DesignLinkError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** Keeps the JSON answer under Vercel's 4.5 MB response limit once base64-encoded. */
const MAX_BYTES = 3 * 1024 * 1024;
const FILE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml", "application/pdf"]);

/** Share links that point at a viewer page, rewritten to the file itself. */
export function directDownloadUrl(raw: string): string {
  const u = new URL(raw);
  const host = u.hostname.toLowerCase();
  const drive = /\/file\/d\/([\w-]{10,})/.exec(u.pathname);
  if (host === "drive.google.com" && drive) return `https://drive.google.com/uc?export=download&id=${drive[1]}`;
  if ((host === "www.dropbox.com" || host === "dropbox.com") && u.pathname.length > 1) {
    u.searchParams.delete("dl");
    u.searchParams.set("raw", "1");
    return u.toString();
  }
  if (host === "1drv.ms" || host.endsWith("onedrive.live.com")) {
    u.searchParams.set("download", "1");
    return u.toString();
  }
  return u.toString();
}

export function isAdobeXd(raw: string) {
  try {
    return /(^|\.)xd\.adobe\.com$/i.test(new URL(raw).hostname);
  } catch {
    return false;
  }
}

/** og:image / twitter:image / image_src from a share page. */
export function previewImageFrom(html: string, base: string): string | null {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const prop = (tag: string, name: string) => new RegExp(`(?:property|name)\\s*=\\s*["']${name}["']`, "i").test(tag);
  const content = (tag: string) => /content\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
  for (const name of ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]) {
    const tag = metas.find((t) => prop(t, name));
    const v = tag && content(tag);
    if (v) return new URL(v.replace(/&amp;/g, "&"), base).toString();
  }
  const link = /<link\b[^>]*rel\s*=\s*["']image_src["'][^>]*href\s*=\s*["']([^"']+)["']/i.exec(html)?.[1];
  return link ? new URL(link, base).toString() : null;
}

const xdHelp = "Adobe XD share links only show the design inside Adobe's viewer. In XD, select the artboard and choose File → Export → PNG (or Export → PDF), then upload that file here.";

async function get(url: string) {
  try {
    return await fetchPublic(url, { maxBytes: MAX_BYTES, accept: "image/*,application/pdf,text/html;q=0.9,*/*;q=0.5" });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === "too-large") throw new DesignLinkError("That file is larger than 3 MB, too big to fetch from a link. Download it and upload the file instead (up to 25 MB).", 413);
    if (/private address|Only http|credentials|ports|Private host/.test(msg)) throw new DesignLinkError("That link can't be opened from Sendable. Use a public share link or upload the file.");
    throw new DesignLinkError("Couldn't open that link. Check it's shared publicly (anyone with the link can view), or upload the file instead.", 502);
  }
}

export async function loadDesignLink(raw: string): Promise<{ dataUrl: string; name: string; note?: string }> {
  const xd = isAdobeXd(raw);
  const first = await get(directDownloadUrl(raw));
  if (first.status === 401 || first.status === 403) throw new DesignLinkError(xd ? xdHelp : "That link needs a sign-in. Make it public (anyone with the link can view) or upload the file instead.");
  if (first.status >= 400) throw new DesignLinkError(xd ? xdHelp : `The link returned an error (${first.status}). Check it, or upload the file instead.`);
  const name = decodeURIComponent(new URL(first.url).pathname.split("/").filter(Boolean).pop() ?? "Linked design").replace(/\.[a-z0-9]+$/i, "").slice(0, 100) || "Linked design";
  if (FILE_TYPES.has(first.type)) return { dataUrl: toDataUrl(first.type, first.bytes), name };

  if (first.type === "text/html" || first.type === "") {
    const html = new TextDecoder().decode(first.bytes);
    const preview = previewImageFrom(html, first.url);
    if (preview) {
      const img = await get(preview);
      if (img.status < 400 && FILE_TYPES.has(img.type)) {
        return { dataUrl: toDataUrl(img.type, img.bytes), name: (/<title>([^<]{1,100})<\/title>/i.exec(html)?.[1] ?? name).trim(), note: "Used the preview image the page publishes. If it's cropped or blurry, export the design as PNG or PDF and upload it instead." };
      }
    }
    throw new DesignLinkError(xd ? xdHelp : "That page doesn't share an image of the design. Export the design as PNG or PDF and upload it, or paste a direct link to the image or PDF.");
  }
  throw new DesignLinkError(`That link is a ${first.type || "file type"} Sendable can't read. Use PNG, JPG, WebP, SVG or PDF.`);
}

function toDataUrl(type: string, bytes: Uint8Array) {
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
}
