import Link from "next/link";
import { Check } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { BRAND } from "@/lib/brand";
import { EMAIL_CLIENTS } from "@/lib/rendering/clients";

const POINTS = [
  `Preview in ${EMAIL_CLIENTS.length} email clients, light and dark`,
  "Accessibility, link, image and spam checks",
  "AI fixes you review before they apply",
  "Send to Salesforce or to real inboxes",
];

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1fr]">
      <div className="flex flex-col p-6 md:p-10">
        <Link href="/" className="w-fit"><Logo /></Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-teal-600 to-teal-900 text-white lg:block">
        <div className="relative flex h-full flex-col justify-center gap-8 p-14">
          <h2 className="max-w-md text-4xl leading-tight font-extrabold tracking-tight">{BRAND.tagline}.</h2>
          <ul className="max-w-md space-y-3.5 text-[15px] text-teal-50">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3"><span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/15"><Check className="size-3.5" /></span>{p}</li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
