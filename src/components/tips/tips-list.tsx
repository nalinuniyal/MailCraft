"use client";
import * as React from "react";
import { Accessibility, ChevronLeft, ChevronRight, Code2, Lightbulb, MessageSquareText, Palette } from "lucide-react";
import { emailTips, GENERAL_TIPS, type Tip, type TipArea, type TipsInput } from "@/lib/email/tips";
import { cn } from "@/lib/utils";

const AREA: Record<TipArea, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  design: { label: "Design", icon: Palette },
  development: { label: "Development", icon: Code2 },
  accessibility: { label: "Accessibility", icon: Accessibility },
  content: { label: "Content", icon: MessageSquareText },
};

/** The builder writes Outlook-safe code itself, so only design and content tips apply there. */
export const BUILDER_TIP_AREAS: TipArea[] = ["design", "content", "accessibility"];

/** Suggestions for better design and development, worked out from the email's HTML. */
export function TipsList({ html, meta, onReveal, className, limit, areas }: { html: string; meta?: TipsInput; onReveal?: (line: number) => void; className?: string; limit?: number; areas?: TipArea[] }) {
  const deferred = React.useDeferredValue(html);
  const tips = React.useMemo(() => emailTips(deferred, meta).filter((t) => !areas || areas.includes(t.area)), [deferred, meta, areas]);
  const shown = limit ? tips.slice(0, limit) : tips;
  return (
    <div className={cn("space-y-2", className)} data-testid="tips-list">
      <p className="text-muted-foreground text-xs">Suggestions read from your HTML to help it look good in more inboxes. They are guidance, not errors, so skip any that don&apos;t fit your email.</p>
      {shown.length === 0 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Nice work: nothing specific to suggest for this email.</p>
          {GENERAL_TIPS.slice(0, 3).map((t) => <TipCard key={t.title} tip={{ ...t, id: t.title }} />)}
        </div>
      ) : (
        shown.map((t) => <TipCard key={t.id} tip={t} onReveal={onReveal} />)
      )}
      {limit && tips.length > limit && <p className="text-muted-foreground text-xs">+{tips.length - limit} more tips.</p>}
    </div>
  );
}

function TipCard({ tip, onReveal }: { tip: Tip; onReveal?: (line: number) => void }) {
  const A = AREA[tip.area];
  return (
    <div className="bg-card rounded-lg border p-3" data-tip={tip.id}>
      <div className="flex items-start gap-2">
        <A.icon className="text-primary mt-0.5 size-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{tip.title}</p>
          <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{tip.detail}</p>
          <div className="mt-1.5 flex items-center gap-2 text-[11px]">
            <span className="bg-muted rounded px-1.5 py-0.5">{A.label}</span>
            {tip.line && onReveal && <button type="button" className="text-primary hover:underline" onClick={() => onReveal(tip.line!)}>Line {tip.line}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export type CarouselTip = Omit<Tip, "id"> & { id?: string; about?: string; href?: string };

/**
 * Tips that slide in one after another on Home. Tips worked out from your most
 * recent email come first, then general advice. Pauses while you hover or focus
 * it, and you can step through by hand.
 */
export function TipsCarousel({ tips: own, intervalMs = 6000 }: { tips?: CarouselTip[]; intervalMs?: number }) {
  const tips = React.useMemo<CarouselTip[]>(() => [...(own ?? []), ...GENERAL_TIPS], [own]);
  const [i, setI] = React.useState(0);
  const [dir, setDir] = React.useState<1 | -1>(1);
  const [paused, setPaused] = React.useState(false);
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only start position and motion preference
    setI(own?.length ? 0 : Math.floor(Date.now() / 86400000) % tips.length);
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [own?.length, tips.length]);
  const go = React.useCallback((step: 1 | -1) => { setDir(step); setI((n) => (n + step + tips.length) % tips.length); }, [tips.length]);
  React.useEffect(() => {
    if (paused || reduced || tips.length < 2) return;
    const t = setTimeout(() => go(1), intervalMs);
    return () => clearTimeout(t);
  }, [i, paused, reduced, go, intervalMs, tips.length]);
  const t = tips[i];
  const A = AREA[t.area];
  return (
    <section
      className="bg-card relative overflow-hidden rounded-2xl border"
      data-testid="tips-carousel"
      aria-roledescription="carousel"
      aria-label="Tips"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-[color-mix(in_oklch,var(--primary)_14%,transparent)] blur-2xl" />
      <div className="relative flex items-start gap-4 p-5">
        <span className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-xl shadow-sm"><Lightbulb className="size-5" /></span>
        <div className="min-h-[76px] min-w-0 flex-1 overflow-hidden" aria-live={paused ? "polite" : "off"}>
          <div key={i} className={cn("animate-in fade-in duration-500", dir === 1 ? "slide-in-from-right-8" : "slide-in-from-left-8")} data-testid="tip-slide">
            <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs font-medium">
              <A.icon className="size-3.5" /> {t.about ? <>Tip for <span className="text-foreground">{t.about}</span></> : <>{A.label} tip</>}
            </p>
            <p className="mt-1 font-semibold">{t.title}</p>
            <p className="text-muted-foreground mt-0.5 text-sm leading-relaxed">{t.detail}</p>
            {t.href && <a href={t.href} className="text-primary mt-1 inline-block text-xs font-medium hover:underline">Open the email →</a>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" className="hover:bg-muted rounded-md p-1.5 transition-colors" aria-label="Previous tip" onClick={() => go(-1)}><ChevronLeft className="size-4" /></button>
          <span className="text-muted-foreground w-12 text-center text-xs tabular-nums">{i + 1}/{tips.length}</span>
          <button type="button" className="hover:bg-muted rounded-md p-1.5 transition-colors" aria-label="Next tip" onClick={() => go(1)}><ChevronRight className="size-4" /></button>
        </div>
      </div>
      <div className="bg-muted h-0.5">
        {!reduced && <div key={`${i}-${paused}`} className={cn("tip-progress bg-primary h-full", paused && "[animation-play-state:paused]")} style={{ "--tip-ms": `${intervalMs}ms` } as React.CSSProperties} />}
      </div>
    </section>
  );
}
