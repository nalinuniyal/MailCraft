import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Paper plane leaving a rounded tile: the email is ready to go. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8 shrink-0", className)}>
      <defs>
        <linearGradient id="sb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "color-mix(in oklch, var(--primary) 80%, white)" }} />
          <stop offset="1" style={{ stopColor: "color-mix(in oklch, var(--primary) 85%, black)" }} />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#sb-g)" />
      <path d="M7.5 15.2 24.6 8.1c.5-.2 1 .3.8.8l-7.1 17.1c-.2.5-.9.5-1.1 0l-2.6-6.1-6.1-2.6c-.5-.2-.5-.9 0-1.1Z" fill="#fff" />
      <path d="m14.6 19.9 5.2-5.2" style={{ stroke: "color-mix(in oklch, var(--primary) 85%, black)" }} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ collapsed = false, className }: { collapsed?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      {!collapsed && <span className="text-[17px] font-bold tracking-tight">{BRAND.name}</span>}
    </div>
  );
}
