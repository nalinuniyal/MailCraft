import "server-only";

/**
 * Figma REST calls with a person's own access token. We only read: who the
 * token belongs to, a file's first frame, and a PNG/JPG render of a frame.
 */
const API = "https://api.figma.com/v1";
/** Keeps the JSON response under Vercel's 4.5 MB limit once base64-encoded. */
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export class FigmaError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

async function figma<T>(token: string, path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { headers: { "X-Figma-Token": token }, signal: AbortSignal.timeout(30_000), cache: "no-store" });
  } catch {
    throw new FigmaError("Couldn't reach Figma. Try again in a minute.", 502);
  }
  if (res.status === 403 || res.status === 401) throw new FigmaError("Figma refused the access token, or it can't open this file. Check the token in Settings and that you can view the file.", 403);
  if (res.status === 404) throw new FigmaError("Figma couldn't find that file or frame. Copy the link again with the frame selected.", 404);
  if (res.status === 429) throw new FigmaError("Figma is rate limiting requests. Try again in a minute.", 429);
  if (!res.ok) throw new FigmaError(`Figma returned an error (${res.status}).`, 502);
  return (await res.json()) as T;
}

export async function figmaMe(token: string): Promise<string> {
  const me = await figma<{ handle?: string; email?: string }>(token, "/me");
  return me.handle || me.email || "Figma user";
}

type Node = { id: string; name: string; type: string; children?: Node[] };

/** When the link has no node-id: the first frame on the first page. */
async function firstFrame(token: string, fileKey: string): Promise<{ id: string; name: string }> {
  const file = await figma<{ name: string; document: Node }>(token, `/files/${fileKey}?depth=2`);
  const page = file.document.children?.[0];
  const frame = page?.children?.find((n) => n.type === "FRAME" || n.type === "COMPONENT" || n.type === "SECTION");
  if (!frame) throw new FigmaError("This file has no frames on its first page. Select the email frame in Figma and copy its link (right-click → Copy link to selection).");
  return { id: frame.id, name: frame.name };
}

/** Renders one frame to JPEG and returns it as a data URL. */
export async function renderFigmaFrame(token: string, fileKey: string, nodeId: string | null): Promise<{ dataUrl: string; name: string }> {
  let name = "Figma design";
  let id = nodeId;
  if (!id) {
    const f = await firstFrame(token, fileKey);
    id = f.id;
    name = f.name;
  } else {
    const nodes = await figma<{ nodes: Record<string, { document?: Node } | null> }>(token, `/files/${fileKey}/nodes?ids=${encodeURIComponent(id)}&depth=1`);
    name = nodes.nodes[id]?.document?.name ?? name;
  }
  // Render at 1x; if that's too heavy to send back, try smaller scales.
  let res: Response | null = null;
  let buf: Uint8Array | null = null;
  for (const scale of [1, 0.6, 0.4]) {
    const img = await figma<{ err: string | null; images: Record<string, string | null> }>(token, `/images/${fileKey}?ids=${encodeURIComponent(id)}&format=jpg&scale=${scale}`);
    const url = img.images[id];
    if (img.err || !url) throw new FigmaError("Figma couldn't render that frame. Pick a frame (not a page) and copy its link.");
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") throw new FigmaError("Figma returned an unexpected image link.", 502);
    try {
      res = await fetch(parsed, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
    } catch {
      throw new FigmaError("Couldn't download the rendered frame from Figma.", 502);
    }
    if (!res.ok) throw new FigmaError("Couldn't download the rendered frame from Figma.", 502);
    buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength <= MAX_IMAGE_BYTES) break;
    buf = null;
  }
  if (!res || !buf) throw new FigmaError("That frame is very large. Select just the email frame, or export it as a PNG and upload the file instead.");
  const type = res.headers.get("content-type")?.startsWith("image/png") ? "image/png" : "image/jpeg";
  return { dataUrl: `data:${type};base64,${Buffer.from(buf).toString("base64")}`, name };
}
