"use client";
import * as React from "react";
import { Check, Moon, Sun, Monitor } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ACCENTS, DEFAULT_ACCENT, setAccentClient, type AccentId } from "@/lib/theme/accents";
import { saveAccent } from "@/lib/actions/settings";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [accent, setAccent] = React.useState<string>(DEFAULT_ACCENT);
  const pick = async (id: AccentId) => {
    setAccent(id);
    setAccentClient(id);
    const r = await saveAccent(id);
    if (!r.ok) toast.error(r.error);
  };
  return (
    <DropdownMenu onOpenChange={(o) => o && setAccent(document.documentElement.dataset.accent ?? DEFAULT_ACCENT)}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Change theme">
          <Sun className="size-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
          <Moon className="absolute size-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="dark"><Moon /> Dark</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light"><Sun /> Light</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system"><Monitor /> System</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">Colour</DropdownMenuLabel>
        <div className="grid grid-cols-5 gap-1.5 px-2 pb-2">
          {ACCENTS.map((a) => (
            <button key={a.id} type="button" onClick={() => pick(a.id)} aria-label={a.label} title={a.label} aria-pressed={accent === a.id}
              className="ring-offset-background focus-visible:ring-ring flex size-7 items-center justify-center rounded-full text-white outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              style={{ backgroundColor: a.swatch }}>
              {accent === a.id && <Check className="size-3.5" />}
            </button>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
