"use client";
import * as React from "react";
import { AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { Align } from "@/lib/builder/types";

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-[11px] leading-snug">{hint}</p>}
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, hint, multiline, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string; multiline?: boolean; rows?: number }) {
  return (
    <Field label={label} hint={hint}>
      {multiline ? <Textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} className="text-sm" /> : <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-8 text-sm" />}
    </Field>
  );
}

export function NumberField({ label, value, onChange, min, max, step = 1, unit = "px" }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  return (
    <Field label={`${label} · ${value}${unit}`}>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-primary w-full" aria-label={label} />
    </Field>
  );
}

export function ColorField({ label, value, onChange, allowEmpty, emptyLabel = "Default" }: { label: string; value: string; onChange: (v: string) => void; allowEmpty?: boolean; emptyLabel?: string }) {
  const valid = /^#[0-9a-f]{6}$/i.test(value);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input type="color" value={valid ? value : "#ffffff"} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5" aria-label={`${label} colour`} />
        <Input value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder={allowEmpty ? emptyLabel : "#000000"} className="h-8 font-mono text-xs" maxLength={9} />
        {allowEmpty && value && <button type="button" className="text-muted-foreground text-xs hover:underline" onClick={() => onChange("")}>Reset</button>}
      </div>
    </Field>
  );
}

export function AlignField({ value, onChange, label = "Alignment" }: { value: Align; onChange: (v: Align) => void; label?: string }) {
  const opts: [Align, React.ComponentType<{ className?: string }>][] = [["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]];
  return (
    <Field label={label}>
      <div className="bg-muted inline-flex rounded-lg p-0.5" role="radiogroup" aria-label={label}>
        {opts.map(([a, Icon]) => (
          <button key={a} type="button" role="radio" aria-checked={value === a} aria-label={a} onClick={() => onChange(a)} className={cn("rounded-md px-2.5 py-1", value === a ? "bg-background shadow-sm" : "text-muted-foreground")}><Icon className="size-4" /></button>
        ))}
      </div>
    </Field>
  );
}

export function SwitchField({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = React.useId();
  return (
    <div className="flex items-start justify-between gap-3">
      <div><Label htmlFor={id} className="text-xs font-medium">{label}</Label>{hint && <p className="text-muted-foreground text-[11px]">{hint}</p>}</div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function SegmentField<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <Field label={label}>
      <div className="bg-muted inline-flex rounded-lg p-0.5">
        {options.map((o) => (
          <button key={String(o.value)} type="button" onClick={() => onChange(o.value)} className={cn("rounded-md px-2.5 py-1 text-xs font-medium", value === o.value ? "bg-background shadow-sm" : "text-muted-foreground")}>{o.label}</button>
        ))}
      </div>
    </Field>
  );
}
