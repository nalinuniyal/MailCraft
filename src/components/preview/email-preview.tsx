"use client";
import * as React from "react";
import { Monitor, Tablet, Smartphone, Moon, Sun, ImageOff, Image as ImageIcon, Info, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { buildPreviewDocument, VIEWPORTS, type ViewportId } from "@/lib/rendering/preview";
import { CLIENT_GROUPS, DARK_LABEL, EMAIL_CLIENTS, getClient } from "@/lib/rendering/clients";
import { cn } from "@/lib/utils";

export interface PreviewState {
  viewport: ViewportId;
  customWidth: number;
  /** EMAIL_CLIENTS id or "none". */
  client: string;
  dark: boolean;
  blockImages: boolean;
}

export const DEFAULT_PREVIEW: PreviewState = { viewport: "desktop", customWidth: 600, client: "none", dark: false, blockImages: false };

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const VIEWPORT_ICONS = { desktop: Monitor, tablet: Tablet, mobile: Smartphone } as const;

/** The sandboxed frame. No allow-scripts, no allow-same-origin: email HTML can never run code in the app. */
export function PreviewFrame({ doc, width, colorScheme = "light", title = "Email preview", className, style }: { doc: string; width: number | string; colorScheme?: "light" | "dark"; title?: string; className?: string; style?: React.CSSProperties }) {
  return (
    <iframe
      title={title}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      srcDoc={doc}
      className={cn("h-full border-0 bg-white", className)}
      // color-scheme on the iframe element drives prefers-color-scheme inside it
      style={{ width, colorScheme, ...style }}
    />
  );
}

export function EmailPreview({ html, state, onStateChange, className }: { html: string; state: PreviewState; onStateChange: (s: PreviewState) => void; className?: string }) {
  const debounced = useDebounced(html, 250);
  const { doc, notes, report, removed: unsupported, darkApplied } = React.useMemo(
    () => buildPreviewDocument(debounced, { client: state.client, dark: state.dark, blockRemoteImages: state.blockImages }),
    [debounced, state.client, state.dark, state.blockImages],
  );
  const width = state.viewport === "custom" ? state.customWidth : VIEWPORTS.find((v) => v.id === state.viewport)!.width;
  const client = getClient(state.client);
  const scheme = darkApplied === "media" ? "dark" : "light";
  const [fullscreen, setFullscreen] = React.useState(false);

  // Scale the frame down when the pane is narrower than the simulated viewport.
  const stageRef = React.useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = React.useState(0);
  React.useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setStageWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = stageWidth && width + 32 > stageWidth ? Math.max(0.3, (stageWidth - 32) / width) : 1;
  const set = (patch: Partial<PreviewState>) => onStateChange({ ...state, ...patch });
  const removed = report.removedElements.length + report.removedAttributes.length;

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
        {VIEWPORTS.map((v) => {
          const Icon = VIEWPORT_ICONS[v.id];
          return (
            <Tooltip key={v.id}>
              <TooltipTrigger asChild>
                <Button size="icon-xs" variant={state.viewport === v.id ? "secondary" : "ghost"} onClick={() => set({ viewport: v.id })} aria-label={`${v.label} (${v.width}px)`} aria-pressed={state.viewport === v.id}>
                  <Icon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{v.label} · {v.width}px</TooltipContent>
            </Tooltip>
          );
        })}
        <div className="flex items-center gap-1">
          <Input
            type="number"
            min={200}
            max={1600}
            aria-label="Custom viewport width"
            value={state.viewport === "custom" ? state.customWidth : width}
            onChange={(e) => set({ viewport: "custom", customWidth: Math.min(1600, Math.max(200, Number(e.target.value) || 600)) })}
            className="h-7 w-[72px] px-2 text-xs tabular-nums"
          />
          <span className="text-muted-foreground text-xs">px</span>
        </div>
        <div className="bg-border mx-1 h-5 w-px" />
        <Select value={state.client} onValueChange={(v) => set({ client: v, viewport: getClient(v) && getClient(v)!.width < 500 ? "mobile" : state.viewport })}>
          <SelectTrigger size="sm" className="h-7 max-w-[190px] text-xs" aria-label="Email client"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Browser (no client rules)</SelectItem>
            {CLIENT_GROUPS.map((g) => (
              <SelectGroup key={g}>
                <SelectLabel>{g}</SelectLabel>
                {EMAIL_CLIENTS.filter((c) => c.group === g).map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon-xs" variant={state.dark ? "secondary" : "ghost"} onClick={() => set({ dark: !state.dark })} aria-label="Toggle dark mode" aria-pressed={state.dark}>
              {state.dark ? <Moon /> : <Sun />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{state.dark ? "Dark mode on" : "Preview in dark mode"}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon-xs" variant={state.blockImages ? "secondary" : "ghost"} onClick={() => set({ blockImages: !state.blockImages })} aria-label="Toggle remote images" aria-pressed={state.blockImages}>
              {state.blockImages ? <ImageOff /> : <ImageIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{state.blockImages ? "Remote images blocked" : "Block remote images"}</TooltipContent>
        </Tooltip>
        <div className="ml-auto flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="icon-xs" variant="ghost" aria-label="About this preview"><Info /></Button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-left">
              {client ? (
                <>
                  <p className="font-medium">{client.label} (simulation)</p>
                  <p className="mt-1">Unsupported CSS is removed using Can I Email data. Dark mode: {DARK_LABEL[client.dark].toLowerCase()}.</p>
                  <p className="mt-1">The real client&apos;s engine can still differ. Use Send test to check real inboxes.</p>
                </>
              ) : <p>Plain browser rendering of your sanitized HTML. Pick a client to apply its rules.</p>}
            </TooltipContent>
          </Tooltip>
          <Button size="icon-xs" variant="ghost" onClick={() => setFullscreen(true)} aria-label="Full-screen preview"><Maximize2 /></Button>
        </div>
      </div>
      {(client || notes.length > 0 || removed > 0) && (
        <div className="bg-muted/40 text-muted-foreground border-b px-3 py-1.5 text-[11px] leading-relaxed">
          {client && <p><span className="text-warning font-medium">Simulation:</span> {client.label} rules applied{unsupported.length ? `, unsupported: ${unsupported.slice(0, 3).map((u) => u.title).join(", ")}${unsupported.length > 3 ? "…" : ""}` : ""}.</p>}
          {notes.map((n) => <p key={n}>{n}</p>)}
          {removed > 0 && <p>Preview sanitizer removed {removed} unsafe item{removed === 1 ? "" : "s"} ({[...new Set([...report.removedElements, ...report.removedAttributes])].slice(0, 4).join(", ")}). Your source is unchanged.</p>}
        </div>
      )}
      <div ref={stageRef} className="bg-muted/30 bg-grid relative min-h-0 flex-1 overflow-hidden" data-testid="preview-stage">
        <div className="absolute inset-0 flex justify-center overflow-hidden p-4">
          <div
            className="shadow-xl ring-1 ring-black/10"
            style={{ width, height: `calc((100% ) / ${scale})`, transform: `scale(${scale})`, transformOrigin: "top center" }}
          >
            <PreviewFrame doc={doc} width={width} colorScheme={scheme} />
          </div>
        </div>
        <div className="bg-background/80 text-muted-foreground absolute right-2 bottom-2 rounded px-1.5 py-0.5 font-mono text-[10px]">
          {width}px{scale < 1 ? ` · ${Math.round(scale * 100)}%` : ""}
        </div>
      </div>
      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="flex h-[92vh] max-w-[96vw] flex-col p-0 sm:max-w-[96vw]">
          <DialogTitle className="border-b px-4 py-3 text-sm">Preview · {client?.label ?? "Browser"} · {width}px</DialogTitle>
          <div className="bg-muted/30 flex min-h-0 flex-1 justify-center overflow-auto p-4">
            <PreviewFrame doc={doc} width={width} colorScheme={scheme} className="shadow-xl" />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
