"use client";
import * as React from "react";
import { Accessibility, Code2, Lightbulb, MessageSquareText, Palette } from "lucide-react";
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

/** One general tip, picked by day, for the dashboard. */
export function TipOfTheDay() {
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- date is browser-only, avoids hydration mismatch
    setI(Math.floor(Date.now() / 86400000) % GENERAL_TIPS.length);
  }, []);
  const t = GENERAL_TIPS[i];
  return (
    <div className="bg-card flex items-start gap-3 rounded-xl border p-4" data-testid="tip-of-the-day">
      <Lightbulb className="text-primary mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Tip</p>
        <p className="text-sm font-medium">{t.title}</p>
        <p className="text-muted-foreground text-sm">{t.detail}</p>
      </div>
      <button type="button" className="text-primary shrink-0 text-xs hover:underline" onClick={() => setI((n) => (n + 1) % GENERAL_TIPS.length)}>Next tip</button>
    </div>
  );
}
