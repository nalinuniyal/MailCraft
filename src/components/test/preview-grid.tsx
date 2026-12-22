"use client";
import * as React from "react";
import { Moon, Sun, ImageOff, Image as ImageIcon, Maximize2, AlertTriangle, Info, Braces } from "lucide-react";
import { findMergeTags } from "@/lib/personalize/merge-tags";
import { hasAmpscript } from "@/lib/personalize/ampscript";
import { renderPersonalized } from "@/lib/personalize/render";
import { useTestData } from "@/components/personalize/use-test-data";
import { TestDataPicker } from "@/components/personalize/test-data-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PreviewFrame } from "@/components/preview/email-preview";
import { CLIENT_GROUPS, DARK_LABEL, DEFAULT_GRID, EMAIL_CLIENTS, type EmailClient } from "@/lib/rendering/clients";
import { buildPreviewDocument, type PreviewDocument } from "@/lib/rendering/preview";
import { cn } from "@/lib/utils";

const TILE_SIZES = { S: 220, M: 300, L: 420 } as const;
type TileSize = keyof typeof TILE_SIZES;
const FRAME_HEIGHT = 1100;

export interface GridSettings {
  clients: string[];
  dark: boolean;
  blockImages: boolean;
  size: TileSize;
  /** Fill merge tags with sample subscriber data, as a real send would. */
  merge: boolean;
}
export const DEFAULT_GRID_SETTINGS: GridSettings = { clients: DEFAULT_GRID, dark: false, blockImages: false, size: "M", merge: true };

/** Lazily mounts children when scrolled near the viewport, so 27 iframes don't all render at once. */
function useInView<T extends Element>(margin = "400px") {
  const ref = React.useRef<T>(null);
  const [seen, setSeen] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setSeen(true);
    }, { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, margin]);
  return [ref, seen] as const;
}

const GRID_GAP = 16;

/** Large tiles stretch so each row fills the full width instead of leaving a gap on the right. */
function useTileWidth(size: TileSize) {
  const [el, ref] = React.useState<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  const base = TILE_SIZES[size];
  if (size !== "L" || width < base) return [ref, base] as const;
  const cols = Math.max(1, Math.floor((width + GRID_GAP) / (base + GRID_GAP)));
  return [ref, Math.floor((width - GRID_GAP * (cols - 1)) / cols)] as const;
}

const ClientTile = React.memo(function ClientTile({ html, client, dark, blockImages, tileWidth, onOpen }: { html: string; client: EmailClient; dark: boolean; blockImages: boolean; tileWidth: number; onOpen: (c: EmailClient) => void }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const preview = React.useMemo<PreviewDocument | null>(() => (inView ? buildPreviewDocument(html, { client: client.id, dark, blockRemoteImages: blockImages }) : null), [inView, html, client.id, dark, blockImages]);
  const scale = tileWidth / client.width;
  const tileHeight = Math.round(tileWidth * 1.25);
  const removed = preview?.removed.length ?? 0;
  return (
    <div ref={ref} className="group bg-card flex flex-col overflow-hidden rounded-xl border shadow-xs" style={{ width: tileWidth }} data-testid="client-tile">
      <button type="button" onClick={() => onOpen(client)} className="relative block cursor-zoom-in overflow-hidden bg-white" style={{ height: tileHeight }} aria-label={`Enlarge ${client.label} preview`}>
        {preview ? (
          <div className="pointer-events-none absolute top-0 left-0 origin-top-left" style={{ width: client.width, height: FRAME_HEIGHT, transform: `scale(${scale})` }}>
            <PreviewFrame doc={preview.doc} width={client.width} colorScheme={dark && preview.darkApplied === "media" ? "dark" : "light"} title={`${client.label} preview`} style={{ height: FRAME_HEIGHT }} />
          </div>
        ) : (
          <div className="bg-muted absolute inset-0 animate-pulse" />
        )}
        <span className="bg-background/90 absolute right-2 bottom-2 rounded-md p-1 opacity-0 shadow transition group-hover:opacity-100"><Maximize2 className="size-3.5" /></span>
      </button>
      <div className="flex items-start justify-between gap-2 border-t px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{client.label}</p>
          <p className="text-muted-foreground text-xs">{client.width}px{dark ? ` · ${client.dark === "none" ? "no dark mode" : `${client.dark} dark`}` : ""}</p>
        </div>
        {removed > 0 ? (
          <Badge variant="outline" className="shrink-0 border-amber-500/40 text-amber-700 dark:text-amber-400" title="CSS features this client drops">
            <AlertTriangle className="size-3" /> {removed}
          </Badge>
        ) : preview ? (
          <Badge variant="outline" className="shrink-0 border-emerald-500/40 text-emerald-700 dark:text-emerald-400">OK</Badge>
        ) : null}
      </div>
    </div>
  );
});

export function PreviewGrid({ html: source, settings, onSettingsChange }: { html: string; settings: GridSettings; onSettingsChange: (s: GridSettings) => void }) {
  const hasTags = React.useMemo(() => findMergeTags(source).length > 0 || hasAmpscript(source) || /%%[A-Za-z_]/.test(source), [source]);
  const data = useTestData();
  const html = React.useMemo(() => (settings.merge && hasTags ? renderPersonalized(source, data.row, data.tables).html : source), [source, settings.merge, hasTags, data.row, data.tables]);
  const [open, setOpen] = React.useState<EmailClient | null>(null);
  const [gridRef, tileWidth] = useTileWidth(settings.size);
  const selected = new Set(settings.clients);
  const clients = EMAIL_CLIENTS.filter((c) => selected.has(c.id));
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSettingsChange({ ...settings, clients: EMAIL_CLIENTS.map((c) => c.id).filter((x) => next.has(x)) });
  };
  const setGroup = (group: string, on: boolean) => {
    const ids = EMAIL_CLIENTS.filter((c) => c.group === group).map((c) => c.id);
    const next = new Set(selected);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    onSettingsChange({ ...settings, clients: EMAIL_CLIENTS.map((c) => c.id).filter((x) => next.has(x)) });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-card flex flex-wrap items-center gap-2 rounded-xl border p-3">
        <Button size="sm" variant={settings.dark ? "default" : "outline"} onClick={() => onSettingsChange({ ...settings, dark: !settings.dark })} aria-pressed={settings.dark}>
          {settings.dark ? <Moon /> : <Sun />} {settings.dark ? "Dark mode" : "Light mode"}
        </Button>
        <Button size="sm" variant={settings.blockImages ? "default" : "outline"} onClick={() => onSettingsChange({ ...settings, blockImages: !settings.blockImages })} aria-pressed={settings.blockImages}>
          {settings.blockImages ? <ImageOff /> : <ImageIcon />} {settings.blockImages ? "Images off" : "Images on"}
        </Button>
        {hasTags && (
          <Button size="sm" variant={settings.merge ? "default" : "outline"} onClick={() => onSettingsChange({ ...settings, merge: !settings.merge })} aria-pressed={settings.merge} title="Fill personalisation (merge tags and AMPscript) from a test data row">
            <Braces /> {settings.merge ? "Test data" : "Raw tags"}
          </Button>
        )}
        {hasTags && settings.merge && <TestDataPicker compact tables={data.tables} table={data.table} rowIndex={data.rowIndex} onSelect={data.select} />}
        <div className="bg-muted ml-auto inline-flex rounded-lg p-0.5" role="group" aria-label="Tile size">
          {(Object.keys(TILE_SIZES) as TileSize[]).map((s) => (
            <button key={s} type="button" onClick={() => onSettingsChange({ ...settings, size: s })} className={cn("rounded-md px-2.5 py-1 text-xs font-medium", settings.size === s ? "bg-background shadow-sm" : "text-muted-foreground")}>{s}</button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={() => onSettingsChange({ ...settings, clients: EMAIL_CLIENTS.map((c) => c.id) })}>All {EMAIL_CLIENTS.length}</Button>
        <Button size="sm" variant="ghost" onClick={() => onSettingsChange({ ...settings, clients: DEFAULT_GRID })}>Popular</Button>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {CLIENT_GROUPS.map((group) => {
          const inGroup = EMAIL_CLIENTS.filter((c) => c.group === group);
          const all = inGroup.every((c) => selected.has(c.id));
          return (
            <fieldset key={group} className="rounded-xl border p-3">
              <legend className="flex w-full items-center justify-between px-1 text-xs font-semibold tracking-wide uppercase">
                <span>{group}</span>
              </legend>
              <button type="button" className="text-primary mb-2 text-xs font-medium hover:underline" onClick={() => setGroup(group, !all)}>{all ? "Clear group" : "Select group"}</button>
              <div className="flex flex-wrap gap-1.5">
                {inGroup.map((c) => (
                  <button key={c.id} type="button" onClick={() => toggle(c.id)} aria-pressed={selected.has(c.id)}
                    className={cn("rounded-full border px-2.5 py-1 text-xs transition", selected.has(c.id) ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted")}>
                    {c.label}
                  </button>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>

      <p className="text-muted-foreground flex items-start gap-2 text-xs">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        These are simulations, not screenshots from real devices. Each tile removes the CSS that client doesn&apos;t support (from Can I Email data), resolves Outlook conditional comments, applies the client&apos;s dark-mode behaviour and Gmail clipping. Confirm important sends with a real test send.
      </p>

      {clients.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">Pick at least one email client above.</p>
      ) : (
        <div ref={gridRef} className="flex flex-wrap gap-4" data-testid="preview-grid">
          {clients.map((c) => (
            <ClientTile key={c.id} html={html} client={c} dark={settings.dark} blockImages={settings.blockImages} tileWidth={tileWidth} onOpen={setOpen} />
          ))}
        </div>
      )}

      <EnlargedPreview html={html} client={open} dark={settings.dark} blockImages={settings.blockImages} onClose={() => setOpen(null)} />
    </div>
  );
}

function EnlargedPreview({ html, client, dark, blockImages, onClose }: { html: string; client: EmailClient | null; dark: boolean; blockImages: boolean; onClose: () => void }) {
  const preview = React.useMemo(() => (client ? buildPreviewDocument(html, { client: client.id, dark, blockRemoteImages: blockImages }) : null), [html, client, dark, blockImages]);
  return (
    <Dialog open={!!client} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] w-[min(1200px,96vw)] max-w-none flex-col gap-3 sm:max-w-none">
        {client && preview && (
          <>
            <DialogHeader>
              <DialogTitle>{client.label}</DialogTitle>
              <DialogDescription>{client.width}px wide · {client.group} · Dark mode: {DARK_LABEL[client.dark].toLowerCase()} · Simulated</DialogDescription>
            </DialogHeader>
            <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1fr_300px]">
              <div className="bg-muted/40 flex min-h-[60vh] justify-center overflow-auto rounded-lg border p-3">
                <PreviewFrame doc={preview.doc} width={client.width} colorScheme={dark && preview.darkApplied === "media" ? "dark" : "light"} title={`${client.label} enlarged preview`} className="min-h-[70vh] rounded shadow" />
              </div>
              <div className="space-y-4 overflow-auto text-sm">
                <section>
                  <h3 className="mb-1.5 font-semibold">CSS this client drops</h3>
                  {preview.removed.length ? (
                    <ul className="space-y-1">
                      {preview.removed.map((r) => (
                        <li key={r.slug} className="flex justify-between gap-2"><span>{r.title}</span><span className="text-muted-foreground">×{r.count}</span></li>
                      ))}
                    </ul>
                  ) : <p className="text-muted-foreground">Nothing detected. Every CSS feature in this email is supported here.</p>}
                </section>
                {preview.notes.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 font-semibold">Notes</h3>
                    <ul className="text-muted-foreground list-disc space-y-1 pl-4">{preview.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
