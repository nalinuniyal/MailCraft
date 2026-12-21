"use client";
import * as React from "react";
import { useActionState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthState } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";

type Field = { name: string; label: string; type?: string; autoComplete?: string; placeholder?: string; required?: boolean; defaultValue?: string; autoFocus?: boolean };

export function AuthForm({
  action,
  fields,
  submitLabel,
  hidden,
  onSubmit,
}: {
  action: (state: AuthState, formData: FormData) => Promise<AuthState>;
  fields: Field[];
  submitLabel: string;
  hidden?: Record<string, string>;
  onSubmit?: (data: FormData) => void;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [shown, setShown] = React.useState<Record<string, boolean>>({});
  return (
    <form action={formAction} onSubmit={(e) => onSubmit?.(new FormData(e.currentTarget))} className="grid gap-4">
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {fields.map((f, i) => {
        const isPw = f.type === "password";
        return (
          <div key={f.name} className="auth-rise grid gap-2" style={{ animationDelay: `${120 + i * 60}ms` }}>
            <Label htmlFor={f.name}>{f.label}</Label>
            <div className="relative">
              <Input
                id={f.name}
                name={f.name}
                type={isPw && shown[f.name] ? "text" : f.type ?? "text"}
                autoComplete={f.autoComplete}
                placeholder={f.placeholder}
                required={f.required ?? true}
                defaultValue={f.defaultValue}
                autoFocus={f.autoFocus}
                className={cn("h-11 transition-shadow focus-visible:shadow-[0_0_0_4px_color-mix(in_oklch,var(--primary)_15%,transparent)]", isPw && "pr-10")}
              />
              {isPw && (
                <button type="button" onClick={() => setShown((s) => ({ ...s, [f.name]: !s[f.name] }))} className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 transition-colors" aria-label={shown[f.name] ? "Hide password" : "Show password"}>
                  {shown[f.name] ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              )}
            </div>
          </div>
        );
      })}
      {state?.error && <p role="alert" className="text-destructive animate-in fade-in slide-in-from-top-1 text-sm">{state.error}</p>}
      {state?.message && <p role="status" className="text-success animate-in fade-in slide-in-from-top-1 text-sm">{state.message}</p>}
      <Button type="submit" disabled={pending} size="lg" className="auth-rise group h-11 w-full" style={{ animationDelay: `${120 + fields.length * 60}ms` }}>
        {pending && <Loader2 className="animate-spin" />}
        {submitLabel}
        {!pending && <ArrowRight className="transition-transform group-hover:translate-x-0.5" />}
      </Button>
    </form>
  );
}
