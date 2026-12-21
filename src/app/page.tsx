import Link from "next/link";
import { Code2, MonitorSmartphone, Sparkles, Cloud, Send, ShieldCheck, Moon, Braces, ArrowRight, Check } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";
import { EMAIL_CLIENTS } from "@/lib/rendering/clients";

const FEATURES = [
  { icon: MonitorSmartphone, title: `${EMAIL_CLIENTS.length} inbox previews`, body: "See Outlook, Gmail, Apple Mail, Yahoo, Samsung and more side by side, built from Can I Email support data." },
  { icon: Moon, title: "Dark mode and images off", body: "Each client's own dark-mode behaviour, plus how your email looks before images load." },
  { icon: ShieldCheck, title: "QA checks", body: "Accessibility, links, images, spam signals, Gmail clipping and CSS support in one run." },
  { icon: Sparkles, title: "Fix with AI", body: "Clear, reviewable fixes. Nothing changes until you approve it." },
  { icon: Cloud, title: "Salesforce and Agentforce", body: "Send finished emails to Salesforce as templates and chat with your Agentforce agent." },
  { icon: Send, title: "Real test sends", body: "Send to your team's real inboxes when you need the final word." },
  { icon: Code2, title: "A real code editor", body: "Syntax highlighting, formatting, versions, a CSS inliner and plain-text versions." },
  { icon: Braces, title: "Works with any platform", body: "Merge tags like {{ first_name }}, {% if %} and *|FNAME|* are understood and previewed." },
];

const TILE_CLIENTS = ["Apple Mail", "Outlook", "Gmail", "iPhone", "Android", "Yahoo"];

export default function Home() {
  return (
    <div className="relative min-h-svh overflow-hidden">
      <div className="auth-blob pointer-events-none absolute -top-40 -right-40 -z-10 size-[36rem] rounded-full bg-[color-mix(in_oklch,var(--primary)_18%,transparent)] blur-3xl" />
      <div className="auth-blob pointer-events-none absolute top-60 -left-40 -z-10 size-[30rem] rounded-full bg-[color-mix(in_oklch,var(--primary)_10%,#22d3ee_8%)] blur-3xl [animation-delay:-7s]" />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <div className="flex gap-2">
          <Button asChild variant="ghost"><Link href="/login">Sign in</Link></Button>
          <Button asChild><Link href="/signup">Get started</Link></Button>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-12 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div className="stagger">
            <p className="bg-accent text-accent-foreground inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"><Check className="size-3.5" /> Build. Test. Send.</p>
            <h1 className="mt-5 text-4xl leading-[1.08] font-extrabold tracking-tight md:text-6xl">Emails that are ready before you hit send.</h1>
            <p className="text-muted-foreground mt-5 max-w-xl text-lg leading-relaxed">{BRAND.description}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/signup">Create free account <ArrowRight /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link href="/login">Sign in</Link></Button>
            </div>
          </div>
          <div className="auth-rise relative [animation-delay:200ms]">
            <div className="bg-accent/60 absolute -inset-6 -z-10 rounded-[2rem] blur-2xl" />
            <div className="auth-float bg-card rounded-2xl border p-4 shadow-xl [animation-duration:7s]">
              <div className="mb-3 flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#ff5f57]" /><span className="size-2.5 rounded-full bg-[#febc2e]" /><span className="size-2.5 rounded-full bg-[#28c840]" />
                <span className="text-muted-foreground ml-2 text-xs font-medium">Inbox previews</span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {TILE_CLIENTS.map((c, i) => (
                  <div key={c} className="overflow-hidden rounded-lg border transition-transform duration-300 hover:-translate-y-1">
                    <div className={i % 3 === 1 ? "bg-[#1f1f1f] p-2" : "bg-white p-2"}>
                      <div className="h-2 w-10 rounded bg-primary/70" />
                      <div className={i % 3 === 1 ? "mt-2 h-10 rounded bg-[#2b2b2b]" : "mt-2 h-10 rounded bg-slate-100"} />
                      <div className={i % 3 === 1 ? "mt-2 h-1.5 w-full rounded bg-[#3a3a3a]" : "mt-2 h-1.5 w-full rounded bg-slate-200"} />
                      <div className={i % 3 === 1 ? "mt-1 h-1.5 w-2/3 rounded bg-[#3a3a3a]" : "mt-1 h-1.5 w-2/3 rounded bg-slate-200"} />
                      <div className="mt-2 h-3 w-12 rounded bg-primary" />
                    </div>
                    <div className="bg-muted/60 text-muted-foreground border-t px-2 py-1 text-[10px] font-medium">{c}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="bg-sidebar border-y">
          <div className="stagger mx-auto grid max-w-6xl gap-4 px-6 py-16 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="lift bg-card rounded-xl border p-5">
                <span className="bg-accent text-accent-foreground flex size-9 items-center justify-center rounded-lg"><f.icon className="size-[18px]" /></span>
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <p className="text-muted-foreground mx-auto max-w-6xl px-6 py-10 text-xs">
          Inbox previews are simulations built from documented client behaviour and Can I Email data. They are not screenshots from the real apps, so use a real test send for final sign-off.
        </p>
      </main>
    </div>
  );
}
