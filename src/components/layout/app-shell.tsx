"use client";
import * as React from "react";
import Link from "next/link";
import { Menu, Plus } from "lucide-react";
import { AppSidebar, SidebarNav } from "./app-sidebar";
import { ThemeToggle } from "./theme-toggle";
import { AppModeButtons } from "./app-mode";
import { UserMenu } from "./user-menu";
import { RememberUser } from "@/components/auth/remember-user";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Logo } from "@/components/brand/logo";

const COOKIE = "mc_sidebar_collapsed";

export function AppShell({
  children,
  initialCollapsed,
  user,
}: {
  children: React.ReactNode;
  initialCollapsed: boolean;
  user: { email: string | null; name: string | null; firstName?: string | null; lastName?: string | null; avatarUrl?: string | null };
}) {
  const [collapsed, setCollapsed] = React.useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const toggle = React.useCallback(() => {
    setCollapsed((c) => {
      document.cookie = `${COOKIE}=${!c ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
      return !c;
    });
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b" && !(e.target as HTMLElement)?.closest(".monaco-editor")) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <div className="bg-sidebar flex h-svh overflow-hidden">
      <AppSidebar collapsed={collapsed} onToggle={toggle} />
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="bg-sidebar w-64 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-16 items-center px-5"><Logo /></div>
          <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="bg-background flex min-w-0 flex-1 flex-col md:my-2 md:mr-2 md:overflow-hidden md:rounded-2xl md:border md:shadow-sm">
        <header className="bg-background/80 supports-[backdrop-filter]:bg-background/70 flex h-16 shrink-0 items-center gap-2 border-b px-3 backdrop-blur md:px-6">
          <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu />
          </Button>
          <div id="page-toolbar" className="flex min-w-0 flex-1 items-center gap-2" />
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/projects?new=1"><Plus /> New email</Link>
          </Button>
          <AppModeButtons />
          <ThemeToggle />
          <UserMenu {...user} />
          <RememberUser email={user.email} firstName={user.firstName} lastName={user.lastName} name={user.name} />
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{children}</main>
      </div>
    </div>
  );
}
