import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { ACCENT_COOKIE, DEFAULT_ACCENT, isAccent } from "@/lib/theme/accents";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { BRAND } from "@/lib/brand";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const sans = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${BRAND.name} – ${BRAND.tagline}`, template: `%s · ${BRAND.name}` },
  description: BRAND.description,
  applicationName: BRAND.name,
  appleWebApp: { capable: true, title: BRAND.name, statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#14191c" },
    { media: "(prefers-color-scheme: light)", color: "#fbfbf8" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Per-request CSP nonce from src/proxy.ts, for next-themes' inline script.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const saved = (await cookies()).get(ACCENT_COOKIE)?.value;
  const accent = isAccent(saved) ? saved : DEFAULT_ACCENT;
  return (
    <html lang="en" suppressHydrationWarning data-accent={accent} className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-full font-sans">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange nonce={nonce}>
          <TooltipProvider>
            {children}
            <Toaster position="bottom-right" />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
