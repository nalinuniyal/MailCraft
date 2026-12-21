"use client";
import * as React from "react";
import { CheckCircle2, Moon, MonitorSmartphone, Send, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const CLIENTS = [
  { name: "Gmail", dark: false, chrome: "bg-white", bar: "bg-[#f2f6fc]" },
  { name: "Outlook", dark: false, chrome: "bg-white", bar: "bg-[#0f6cbd]/10" },
  { name: "Apple Mail · Dark", dark: true, chrome: "bg-[#1c1c1e]", bar: "bg-[#2c2c2e]" },
  { name: "iPhone", dark: false, chrome: "bg-white", bar: "bg-slate-100" },
];

const FEATURES = [
  { icon: MonitorSmartphone, text: "See your email in 27 inboxes before anyone else does" },
  { icon: Sparkles, text: "Turn a Figma design or a one-line brief into email code" },
  { icon: ShieldCheck, text: "Catch broken links, missing alt text and spam triggers" },
  { icon: Send, text: "Send to Salesforce or your team's real inboxes" },
];

/** The animated right-hand panel on sign-in and sign-up. Purely decorative. */
export function AuthShowcase() {
  const [i, setI] = React.useState(0);
  const [f, setF] = React.useState(0);
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = setInterval(() => setI((n) => (n + 1) % CLIENTS.length), 3200);
    const b = setInterval(() => setF((n) => (n + 1) % FEATURES.length), 4200);
    return () => { clearInterval(a); clearInterval(b); };
  }, []);
  const c = CLIENTS[i];
  const Feature = FEATURES[f];

  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden p-10 xl:p-14" aria-hidden>
      {/* Moving colour and a fine grid behind everything */}
      <div className="auth-blob absolute -top-32 -left-24 size-[28rem] rounded-full bg-[color-mix(in_oklch,var(--primary)_70%,#ec4899)] opacity-60 blur-3xl" />
      <div className="auth-blob absolute -right-32 -bottom-40 size-[32rem] rounded-full bg-[color-mix(in_oklch,var(--primary)_60%,#22d3ee)] opacity-50 blur-3xl [animation-delay:-6s]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.06)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_75%)]" />

      <div className="relative">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur">
          <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-75" /><span className="relative inline-flex size-2 rounded-full bg-emerald-300" /></span>
          Email studio for teams
        </p>
        <h2 className="mt-6 max-w-lg text-4xl leading-[1.05] font-extrabold tracking-tight xl:text-5xl">
          Every email,{" "}
          <span className="bg-gradient-to-r from-white via-white/80 to-white/60 bg-clip-text text-transparent">ready before you hit send.</span>
        </h2>
        <div className="mt-5 flex h-7 items-center gap-2.5 text-[15px] text-white/85">
          <Feature.icon className="size-5 shrink-0" />
          <span key={f} className="animate-in fade-in slide-in-from-bottom-2 duration-500">{Feature.text}</span>
        </div>
      </div>

      {/* Inbox preview that flips between clients */}
      <div className="relative mx-auto w-full max-w-md py-8">
        <div className="auth-float absolute -top-2 -left-6 z-10 flex items-center gap-2 rounded-xl border border-white/20 bg-white/15 px-3 py-2 text-xs font-medium shadow-lg backdrop-blur-md">
          <CheckCircle2 className="size-4 text-emerald-300" /> Accessibility 98
        </div>
        <div className="auth-float absolute -right-4 bottom-2 z-10 flex items-center gap-2 rounded-xl border border-white/20 bg-white/15 px-3 py-2 text-xs font-medium shadow-lg backdrop-blur-md [animation-delay:-2.5s]">
          <Moon className="size-4 text-amber-200" /> Dark mode safe
        </div>
        <div className="rounded-2xl border border-white/20 bg-white/10 p-2 shadow-2xl backdrop-blur-md">
          <div className="mb-2 flex items-center gap-1.5 px-2 pt-1">
            <span className="size-2.5 rounded-full bg-[#ff5f57]" /><span className="size-2.5 rounded-full bg-[#febc2e]" /><span className="size-2.5 rounded-full bg-[#28c840]" />
            <span key={c.name} className="animate-in fade-in ml-2 text-xs font-medium text-white/80 duration-500">{c.name}</span>
            <span className="ml-auto flex gap-1">{CLIENTS.map((x, n) => <span key={x.name} className={cn("h-1 rounded-full transition-all duration-500", n === i ? "w-5 bg-white" : "w-1.5 bg-white/40")} />)}</span>
          </div>
          <div key={i} className={cn("animate-in fade-in zoom-in-[0.98] overflow-hidden rounded-xl duration-500", c.chrome)}>
            <div className={cn("flex items-center gap-2 px-4 py-2.5", c.bar)}>
              <span className="size-6 rounded-full bg-[var(--primary)]" />
              <div className="grid gap-1"><span className={cn("h-2 w-24 rounded", c.dark ? "bg-white/40" : "bg-slate-300")} /><span className={cn("h-1.5 w-36 rounded", c.dark ? "bg-white/20" : "bg-slate-200")} /></div>
            </div>
            <div className="space-y-3 p-5">
              <div className={cn("h-24 rounded-lg", c.dark ? "bg-gradient-to-br from-[#3a3a3c] to-[#2c2c2e]" : "bg-gradient-to-br from-[color-mix(in_oklch,var(--primary)_25%,white)] to-[color-mix(in_oklch,var(--primary)_10%,white)]")} />
              <span className={cn("block h-3 w-3/4 rounded", c.dark ? "bg-white/70" : "bg-slate-800/80")} />
              <span className={cn("block h-2 w-full rounded", c.dark ? "bg-white/25" : "bg-slate-200")} />
              <span className={cn("block h-2 w-5/6 rounded", c.dark ? "bg-white/25" : "bg-slate-200")} />
              <span className="auth-shimmer block h-8 w-32 rounded-md bg-[var(--primary)]" />
            </div>
          </div>
        </div>
      </div>

      <p className="relative text-xs text-white/60">Previews are simulations from documented client behaviour. Confirm final sends with a real test email.</p>
    </div>
  );
}
