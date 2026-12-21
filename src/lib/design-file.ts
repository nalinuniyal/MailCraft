/**
 * Browser-side reading of design files for "Import a design". Images and PDFs
 * become a few JPEG slices the AI can read; HTML and .eml files are imported
 * as code directly, no AI needed.
 */
export const DESIGN_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml,application/pdf,.pdf,.html,.htm,.txt,.eml,.png,.jpg,.jpeg,.webp,.gif,.svg";
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const TARGET_WIDTH = 1000;
const SLICE_HEIGHT = 1800;
const MAX_SLICES = 6;
const MAX_PDF_PAGES = 6;
/** Keep in step with MAX_DESIGN_BASE64 on the server. */
const MAX_TOTAL_BASE64 = 3_800_000;

export type DesignFile =
  | { kind: "images"; name: string; slices: string[]; width: number; height: number }
  | { kind: "html"; name: string; html: string };

export type DesignFileResult = { ok: true; file: DesignFile } | { ok: false; error: string };

const baseName = (n: string) => n.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) || "Imported design";

export async function readDesignFile(file: File): Promise<DesignFileResult> {
  const lower = file.name.toLowerCase();
  if (file.size === 0) return { ok: false, error: "The file is empty." };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: "The file is larger than 25 MB. Export at 1x scale, or just the email frame." };
  if (lower.endsWith(".fig")) return { ok: false, error: "Figma files can't be read directly. In Figma, select the email frame and either Export it as PNG, or use Copy link to selection and paste the link here." };
  if (/\.(psd|sketch|xd|ai|indd|afdesign|cdr)$/.test(lower)) return { ok: false, error: "That app's own file format can't be read in the browser. Export the email design as PNG or PDF (in Adobe XD: File → Export → PNG; Photoshop/Illustrator: Export As → PNG or Save as PDF), then upload that." };
  try {
    if (/\.(html?|txt)$/.test(lower) || file.type === "text/html") return htmlResult(file.name, await file.text());
    if (lower.endsWith(".eml") || file.type === "message/rfc822") {
      const html = emlToHtml(await file.text());
      return html ? htmlResult(file.name, html) : { ok: false, error: "This email file has no HTML part." };
    }
    if (lower.endsWith(".pdf") || file.type === "application/pdf") return { ok: true, file: await fromCanvases(file.name, await renderPdf(file)) };
    if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return { ok: true, file: await fromCanvases(file.name, [await imageToCanvas(file)]) };
  } catch (e) {
    return { ok: false, error: (e as Error).message || "Couldn't read that file." };
  }
  return { ok: false, error: "Upload a PNG, JPG, WebP, SVG or PDF of the design, or an HTML/.eml email." };
}

function htmlResult(name: string, text: string): DesignFileResult {
  if (!/<[a-z!][^>]*>/i.test(text)) return { ok: false, error: "This doesn't look like HTML (no tags found)." };
  if (new TextEncoder().encode(text).length > 1024 * 1024) return { ok: false, error: "The HTML is larger than 1 MB." };
  return { ok: true, file: { kind: "html", name: baseName(name), html: text } };
}

/* ---------- .eml ---------- */

function decodeQp(s: string) {
  const bytes: number[] = [];
  const src = s.replace(/=\r?\n/g, "");
  for (let i = 0; i < src.length; i++) {
    if (src[i] === "=" && /^[0-9A-F]{2}$/i.test(src.slice(i + 1, i + 3))) { bytes.push(parseInt(src.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(src.charCodeAt(i) & 0xff);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function decodeB64(s: string) {
  const bin = atob(s.replace(/\s+/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Pulls the text/html part out of a MIME message (handles nested multiparts, QP and base64). */
export function emlToHtml(raw: string): string | null {
  const text = raw.replace(/\r\n/g, "\n");
  const split = text.indexOf("\n\n");
  if (split < 0) return /<html/i.test(text) ? text : null;
  const head = text.slice(0, split).replace(/\n[ \t]+/g, " ");
  const body = text.slice(split + 2);
  const type = /^content-type:\s*([^;\n]+)(.*)$/im.exec(head);
  const enc = /^content-transfer-encoding:\s*(\S+)/im.exec(head)?.[1].toLowerCase();
  const ctype = type?.[1].trim().toLowerCase() ?? "text/plain";
  if (ctype.startsWith("multipart/")) {
    const boundary = /boundary="?([^";\n]+)"?/i.exec(type?.[2] ?? "")?.[1];
    if (!boundary) return null;
    const parts = body.split(`--${boundary}`).slice(1).filter((p) => !p.startsWith("--"));
    for (const p of parts) {
      const found = emlToHtml(p.replace(/^\n/, ""));
      if (found) return found;
    }
    return null;
  }
  if (ctype !== "text/html") return null;
  return enc === "base64" ? decodeB64(body) : enc === "quoted-printable" ? decodeQp(body) : body;
}

/* ---------- images and PDFs ---------- */

async function imageToCanvas(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode().catch(() => { throw new Error("Couldn't open that image."); });
    const w = img.naturalWidth || 1000;
    const h = img.naturalHeight || 1000;
    const scale = Math.min(1, TARGET_WIDTH / w);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; // transparent PNGs and SVGs read better on white
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderPdf(file: File): Promise<HTMLCanvasElement[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const pages: HTMLCanvasElement[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PDF_PAGES); n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, TARGET_WIDTH / base.width) });
    const c = document.createElement("canvas");
    c.width = Math.round(viewport.width);
    c.height = Math.round(viewport.height);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvas: c, canvasContext: ctx, viewport }).promise;
    pages.push(c);
  }
  await task.destroy();
  if (!pages.length) throw new Error("This PDF has no pages.");
  return pages;
}

/** Stacks pages, then cuts into readable JPEG slices within the request budget. */
async function fromCanvases(name: string, canvases: HTMLCanvasElement[]): Promise<DesignFile> {
  const width = Math.max(...canvases.map((c) => c.width));
  const height = canvases.reduce((s, c) => s + c.height, 0);
  // Very tall designs are scaled down so they fit in MAX_SLICES slices.
  const scale = Math.min(1, (SLICE_HEIGHT * MAX_SLICES) / height);
  const W = Math.max(1, Math.round(width * scale));
  const H = Math.max(1, Math.round(height * scale));
  const all = document.createElement("canvas");
  all.width = W;
  all.height = H;
  const ctx = all.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  let y = 0;
  for (const c of canvases) {
    ctx.drawImage(c, 0, y, Math.round(c.width * scale), Math.round(c.height * scale));
    y += Math.round(c.height * scale);
  }
  for (const quality of [0.85, 0.7, 0.55]) {
    const slices: string[] = [];
    for (let top = 0; top < H; top += SLICE_HEIGHT) {
      const h = Math.min(SLICE_HEIGHT, H - top);
      if (h < 32 && slices.length) break; // a sliver adds nothing
      const s = document.createElement("canvas");
      s.width = W;
      s.height = Math.max(32, h);
      const sctx = s.getContext("2d")!;
      sctx.fillStyle = "#ffffff";
      sctx.fillRect(0, 0, s.width, s.height);
      sctx.drawImage(all, 0, top, W, h, 0, 0, W, h);
      slices.push(s.toDataURL("image/jpeg", quality));
    }
    if (slices.reduce((n, d) => n + d.length, 0) <= MAX_TOTAL_BASE64) return { kind: "images", name: baseName(name), slices, width: W, height: H };
  }
  throw new Error("The design is too detailed to send in one go. Export a smaller frame or at 1x scale.");
}
