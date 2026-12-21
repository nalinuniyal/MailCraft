"use client";
import Link from "next/link";
import { LogOut, Settings, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/actions/auth";
import { initialsFor } from "@/lib/initials";

export function UserMenu({ email, name, firstName, lastName, avatarUrl }: { email: string | null; name: string | null; firstName?: string | null; lastName?: string | null; avatarUrl?: string | null }) {
  const initials = initialsFor({ firstName, lastName, name, email });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="Account menu">
          <span className="bg-primary/15 text-primary flex size-7 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold" data-testid="header-avatar">
            {/* eslint-disable-next-line @next/next/no-img-element -- small data: URL, nothing to optimise */}
            {avatarUrl ? <img src={avatarUrl} alt="" className="size-full object-cover" /> : initials}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-foreground">
          <div className="truncate text-sm font-medium">{name || "Your account"}</div>
          <div className="text-muted-foreground truncate text-xs font-normal">{email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/settings"><Settings /> Settings</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/settings#profile"><User /> Profile</Link></DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={signOut}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full"><LogOut /> Sign out</button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
