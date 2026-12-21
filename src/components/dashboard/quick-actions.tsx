"use client";
import * as React from "react";
import Link from "next/link";
import { LayoutPanelTop, Sparkles, Code2, Upload, LayoutTemplate, MonitorSmartphone, ImageUp } from "lucide-react";
import { NewEmailDialog, type NewEmailMode } from "@/components/projects/new-email-dialog";

const ACTIONS = [
  { mode: "builder" as const, label: "Drag & drop", desc: "Build visually from blocks, no code needed", icon: LayoutPanelTop },
  { mode: "ai" as const, label: "Write with AI", desc: "Describe the email, get a full draft", icon: Sparkles },
  { mode: "design" as const, label: "From a design", desc: "Upload a Figma export, image or PDF and get email code", icon: ImageUp },
  { mode: "blank" as const, label: "Code from scratch", desc: "Responsive, email-safe starter code", icon: Code2 },
  { mode: "upload" as const, label: "Upload or paste HTML", desc: "Bring an email you already have", icon: Upload },
];

export function QuickActions() {
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<NewEmailMode>("builder");
  const cls = "bg-card hover:border-primary/50 hover:shadow-md group flex flex-col items-start gap-4 rounded-2xl border p-5 text-left transition-all";
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {ACTIONS.map((a) => (
        <button key={a.mode} type="button" className={cls} onClick={() => { setMode(a.mode); setOpen(true); }}>
          <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-xl"><a.icon className="size-5" /></span>
          <span><span className="block font-semibold">{a.label}</span><span className="text-muted-foreground mt-0.5 block text-sm">{a.desc}</span></span>
        </button>
      ))}
      <Link href="/templates" className={cls}>
        <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-xl"><LayoutTemplate className="size-5" /></span>
        <span><span className="block font-semibold">Use a template</span><span className="text-muted-foreground mt-0.5 block text-sm">Tested starters for common emails</span></span>
      </Link>
      <Link href="/test" className={cls}>
        <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-xl"><MonitorSmartphone className="size-5" /></span>
        <span><span className="block font-semibold">Test an email</span><span className="text-muted-foreground mt-0.5 block text-sm">Previews in every major inbox</span></span>
      </Link>
      <NewEmailDialog open={open} onOpenChange={setOpen} initialMode={mode} />
    </div>
  );
}
