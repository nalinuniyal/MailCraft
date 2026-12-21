import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { AuthShowcase } from "@/components/auth/auth-showcase";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="relative flex flex-col overflow-hidden p-6 md:p-10">
        {/* Soft colour wash behind the form */}
        <div className="pointer-events-none absolute -top-40 -left-40 size-[30rem] rounded-full bg-[color-mix(in_oklch,var(--primary)_14%,transparent)] blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_7%,transparent)_1px,transparent_1px)] [mask-image:linear-gradient(to_bottom,black,transparent_70%)] bg-[size:22px_22px]" />
        <Link href="/" className="auth-rise relative w-fit"><Logo /></Link>
        <div className="relative flex flex-1 items-center justify-center py-10">
          <div className="bg-card/80 w-full max-w-[420px] rounded-2xl border p-7 shadow-[0_20px_60px_-20px_color-mix(in_oklch,var(--primary)_30%,transparent)] backdrop-blur-xl md:p-9">{children}</div>
        </div>
        <p className="text-muted-foreground relative text-center text-xs">© {new Date().getFullYear()} Sendable</p>
      </div>
      <aside className="relative hidden bg-[linear-gradient(135deg,color-mix(in_oklch,var(--primary)_92%,black),color-mix(in_oklch,var(--primary)_55%,#0b1020))] text-white lg:block">
        <AuthShowcase />
      </aside>
    </div>
  );
}
