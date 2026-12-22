"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, Lightbulb, X } from "lucide-react";
import { emailTips, GENERAL_TIPS, type Tip } from "@/lib/email/tips";
import { cn } from "@/lib/utils";

const HIDE_KEY = "sendable.editorTips";
export const SHOW_TIPS_EVENT = "sendable:show-editor-tips";
const INTERVAL_MS = 8000;

/**
 * A slim, animated strip under the editor toolbar. Tips about the open email come
 * first (with a jump to the line), then general email development advice. New
 * findings flash so they get noticed; hover pauses it.
 */
export function EditorTipBar({ html, onReveal, onShowAll }: { html: string; onReveal: (line: number) => void; onShowAll: () => void }) {
  const [hidden, setHidden] = React.useState(true);
  // Work out tips once typing pauses, not on every keystroke.
  const [deferred, setDeferred] = React.useState(html);
  React.useEffect(() => {
    const t = setTimeout(() => setDeferred(html), 700);
    return () => clearTimeout(t);
  }, [html]);
  const own = React.useMemo(() => emailTips(deferred), [deferred]);
  const tips = React.useMemo<(Omit<Tip, "id"> & { own?: boolean })[]>(() => [...own.map((t) => ({ ...t, own: true })), ...GENERAL_TIPS], [own]);
  const [i, setI] = React.useState(0);
  const [dir, setDir] = React.useState<1 | -1>(1);
  const [paused, setPaused] = React.useState(false);
  const [reduced, setReduced] = React.useState(false);
  const [flash, setFlash] = React.useState(false);
  const seen = React.useRef<Set<string> | null>(null);

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only preferences
    setHidden(localStorage.getItem(HIDE_KEY) === "off");
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const show = () => { localStorage.removeItem(HIDE_KEY); setHidden(false); };
    window.addEventListener(SHOW_TIPS_EVENT, show);
    return () => window.removeEventListener(SHOW_TIPS_EVENT, show);
  }, []);

  // When a new finding about this email appears, jump to it and flash.
  React.useEffect(() => {
    const ids = new Set(own.map((t) => t.title));
    if (seen.current) {
      const fresh = own.findIndex((t) => !seen.current!.has(t.title));
      if (fresh >= 0) {
        setDir(1);
        setI(fresh);
        setFlash(true);
        const t = setTimeout(() => setFlash(false), 1600);
        seen.current = ids;
        return () => clearTimeout(t);
      }
    }
    seen.current = ids;
  }, [own]);

  const n = tips.length;
  const index = i % n;
  const go = React.useCallback((step: 1 | -1) => { setDir(step); setI((x) => (x % n + step + n) % n); }, [n]);
  React.useEffect(() => {
    if (hidden || paused || reduced || n < 2) return;
    const t = setTimeout(() => go(1), INTERVAL_MS);
    return () => clearTimeout(t);
  }, [index, hidden, paused, reduced, go, n]);

  if (hidden) return null;
  const t = tips[index];
  const close = () => { localStorage.setItem(HIDE_KEY, "off"); setHidden(true); };

  return (
    <div
      className={cn("relative flex items-center gap-2 overflow-hidden border-b bg-[color-mix(in_oklch,var(--primary)_6%,var(--background))] px-2 py-1 text-xs md:px-3", flash && "tip-flash")}
      data-testid="editor-tip-bar"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <span className={cn("bg-primary text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-md", !reduced && "tip-bulb")}><Lightbulb className="size-3" /></span>
      {t.own && <span className="bg-primary/15 text-primary shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase">Your email</span>}
      <div className="min-w-0 flex-1 overflow-hidden" aria-live="polite">
        <p key={index} className={cn("animate-in fade-in truncate duration-500", dir === 1 ? "slide-in-from-bottom-2" : "slide-in-from-top-2")} title={`${t.title}. ${t.detail}`} data-testid="editor-tip">
          <span className="font-medium">{t.title}.</span> <span className="text-muted-foreground">{t.detail}</span>
        </p>
      </div>
      {t.line ? <button type="button" className="text-primary shrink-0 font-medium hover:underline" onClick={() => onReveal(t.line!)}>Show me</button> : null}
      <button type="button" className="text-muted-foreground hover:text-foreground hidden shrink-0 sm:inline" onClick={onShowAll}>All tips{own.length ? ` (${own.length})` : ""}</button>
      <div className="flex shrink-0 items-center">
        <button type="button" className="hover:bg-muted rounded p-0.5" aria-label="Previous tip" onClick={() => go(-1)}><ChevronLeft className="size-3.5" /></button>
        <span className="text-muted-foreground w-10 text-center tabular-nums">{index + 1}/{n}</span>
        <button type="button" className="hover:bg-muted rounded p-0.5" aria-label="Next tip" onClick={() => go(1)}><ChevronRight className="size-3.5" /></button>
        <button type="button" className="hover:bg-muted ml-1 rounded p-0.5" aria-label="Hide tips" title="Hide tips (bring them back from the Tips tab)" onClick={close}><X className="size-3.5" /></button>
      </div>
      {!reduced && !paused && n > 1 && <div key={index} className="tip-progress bg-primary/60 absolute bottom-0 left-0 h-px w-full" style={{ "--tip-ms": `${INTERVAL_MS}ms` } as React.CSSProperties} />}
    </div>
  );
}
