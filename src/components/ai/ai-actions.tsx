"use client";
import * as React from "react";
import { Languages, Loader2, MessageSquareQuote, Moon, Smartphone, Accessibility, Scissors, SpellCheck, Mail, Wand2, Gauge, ImageIcon, MousePointerClick, Check, Palette, Lightbulb } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updateProjectMeta } from "@/lib/actions/projects";

export const NOTES_KEY = "sendable.ai.notes";
export function readStyleNotes() {
  try { return localStorage.getItem(NOTES_KEY) ?? ""; } catch { return ""; }
}

const ACTIONS: { group: string; items: { label: string; icon: React.ComponentType<{ className?: string }>; prompt: string }[] }[] = [
  { group: "Copy", items: [
    { label: "Improve the copy", icon: Wand2, prompt: "Improve the copy in this email: clearer, more persuasive and scannable. Keep the meaning, facts, links and structure. Change only text content." },
    { label: "Make it shorter", icon: Scissors, prompt: "Shorten the copy by about 30% without losing key information or the call to action. Change only text content." },
    { label: "Fix grammar and spelling", icon: SpellCheck, prompt: "Fix grammar, spelling and punctuation in the visible text. Do not change tone or meaning." },
    { label: "Stronger call to action", icon: MousePointerClick, prompt: "Make the main call to action clearer and more compelling (button label and the sentence before it). Suggest one change." },
  ] },
  { group: "Code", items: [
    { label: "Make it dark-mode safe", icon: Moon, prompt: "Make this email look good in dark mode: add color-scheme meta tags, prefers-color-scheme styles and [data-ogsc]/[data-ogsb] rules for Outlook.com, and fix logos or text that would disappear." },
    { label: "Make it mobile-friendly", icon: Smartphone, prompt: "Make this email work well on phones: fluid widths, stacking columns with a media query, readable font sizes (at least 14px) and tap targets of at least 44px." },
    { label: "Fix for Outlook", icon: Mail, prompt: "Find and fix things that break in Outlook for Windows (Word engine): add MSO conditional ghost tables, bulletproof buttons, explicit widths, and replace unsupported CSS." },
    { label: "Reduce size for Gmail", icon: Gauge, prompt: "Reduce the HTML size so Gmail won't clip it (limit about 102 KB): remove redundant styles, comments and empty elements without changing how it looks." },
  ] },
  { group: "Accessibility", items: [
    { label: "Write alt text", icon: ImageIcon, prompt: "Write meaningful alt text for every image (empty alt=\"\" for purely decorative images)." },
    { label: "Accessibility pass", icon: Accessibility, prompt: "Improve accessibility: lang and dir attributes, role=\"presentation\" on layout tables, a descriptive <title>, real heading tags, link text that makes sense out of context, and sufficient colour contrast." },
  ] },
];

const TONES = ["Friendly", "Professional", "Playful", "Urgent", "Luxury", "Minimal"];
const LANGUAGES = ["Spanish", "French", "German", "Italian", "Portuguese", "Dutch", "Hindi", "Japanese", "Chinese (Simplified)", "Arabic", "Korean", "Polish", "Swedish", "Turkish"];

export function AiActions({ html, projectId, onRun }: { html: string; projectId: string; onRun: (prompt: string) => void }) {
  const [tone, setTone] = React.useState(TONES[0]);
  const [lang, setLang] = React.useState(LANGUAGES[0]);
  const [notes, setNotes] = React.useState("");
  const [subjects, setSubjects] = React.useState<{ subject: string; preheader: string; angle: string }[] | null>(null);
  const [loadingSubjects, setLoadingSubjects] = React.useState(false);
  const [used, setUsed] = React.useState<number | null>(null);

  React.useEffect(() => {
    // Notes live in this browser only; read them after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotes(readStyleNotes());
  }, []);

  const saveNotes = (v: string) => {
    setNotes(v);
    try { localStorage.setItem(NOTES_KEY, v.slice(0, 2000)); } catch {}
  };

  const genSubjects = async () => {
    setLoadingSubjects(true);
    try {
      const res = await fetch("/api/ai/subjects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ html }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setSubjects(json.variants);
      setUsed(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingSubjects(false);
    }
  };
  const applySubject = async (i: number) => {
    const v = subjects![i];
    const r = await updateProjectMeta(projectId, { subject: v.subject, preheader: v.preheader });
    if (r.ok) { setUsed(i); toast.success("Subject and preview text saved to this email"); } else toast.error(r.error);
  };

  return (
    <div className="space-y-5 p-3">
      <p className="text-muted-foreground text-xs">One-click AI actions. Each one proposes changes that you review before anything is applied.</p>
      {ACTIONS.map((g) => (
        <section key={g.group}>
          <h4 className="text-muted-foreground mb-1.5 text-[11px] font-semibold tracking-wide uppercase">{g.group}</h4>
          <div className="grid grid-cols-2 gap-1.5">
            {g.items.map((a) => (
              <button key={a.label} type="button" onClick={() => onRun(a.prompt)} className="hover:border-primary/50 hover:bg-primary/5 flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium" data-testid="ai-action">
                <a.icon className="text-primary size-4 shrink-0" /> {a.label}
              </button>
            ))}
          </div>
        </section>
      ))}

      <section className="space-y-2">
        <h4 className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">Tone and language</h4>
        <div className="flex gap-1.5">
          <Select value={tone} onValueChange={setTone}><SelectTrigger className="h-8 flex-1 text-xs"><SelectValue /></SelectTrigger><SelectContent>{TONES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
          <Button size="sm" variant="outline" onClick={() => onRun(`Rewrite the visible copy in a ${tone.toLowerCase()} tone. Keep facts, links, merge tags and structure. Change only text content.`)}><Palette /> Change tone</Button>
        </div>
        <div className="flex gap-1.5">
          <Select value={lang} onValueChange={setLang}><SelectTrigger className="h-8 flex-1 text-xs"><SelectValue /></SelectTrigger><SelectContent>{LANGUAGES.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent></Select>
          <Button size="sm" variant="outline" onClick={() => onRun(`Translate all visible text (including alt text, the <title> and the preheader) into ${lang}. Set the html lang attribute${lang === "Arabic" ? " and dir=\"rtl\"" : ""}. Keep merge tags, links and code unchanged.`)}><Languages /> Translate</Button>
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">Subject lines</h4>
          <Button size="xs" variant="outline" onClick={genSubjects} disabled={loadingSubjects}>{loadingSubjects ? <Loader2 className="animate-spin" /> : <Lightbulb />} {subjects ? "More ideas" : "Suggest 6"}</Button>
        </div>
        {subjects && (
          <ul className="space-y-1.5" data-testid="ai-subjects">
            {subjects.map((v, i) => (
              <li key={i} className="rounded-lg border p-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="font-medium">{v.subject}</p><p className="text-muted-foreground">{v.preheader}</p><p className="text-primary mt-0.5 text-[10px] font-semibold uppercase">{v.angle}</p></div>
                  <Button size="xs" variant={used === i ? "secondary" : "ghost"} onClick={() => applySubject(i)}>{used === i ? <Check /> : null} {used === i ? "Used" : "Use"}</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-1.5">
        <h4 className="text-muted-foreground flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase"><MessageSquareQuote className="size-3.5" /> Brand and style notes</h4>
        <Textarea value={notes} onChange={(e) => saveNotes(e.target.value)} rows={4} maxLength={2000} className="text-xs" placeholder={"e.g. We're Northwind, a friendly outdoor brand. British English. Never use exclamation marks. Buttons say 'Shop now'."} />
        <p className="text-muted-foreground text-[11px]">Sent with every AI request from this browser, so drafts and edits match your brand.</p>
      </section>
    </div>
  );
}
