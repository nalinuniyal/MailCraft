"use client";
import * as React from "react";
import { Download, Maximize2, Minimize2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export const AUTO_FULLSCREEN_KEY = "sendable.autoFullscreen";
const EXITED_KEY = "sendable.fullscreenExited";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/**
 * Two ways to use Sendable without the browser's tabs and address bar:
 * install it as an app (its own window), or switch the tab to full screen.
 */
export function AppModeButtons() {
  const [install, setInstall] = React.useState<InstallPrompt | null>(null);
  const [full, setFull] = React.useState(false);
  const [standalone, setStandalone] = React.useState(true);

  React.useEffect(() => {
    const mq = window.matchMedia("(display-mode: standalone)");
    const sync = () => setStandalone(mq.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    sync();
    mq.addEventListener("change", sync);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPrompt);
    };
    const onInstalled = () => setInstall(null);
    const onFull = () => {
      const on = !!document.fullscreenElement;
      setFull(on);
      // Esc (or the button) leaves full screen; don't pull the person back in until their next visit.
      if (!on) sessionStorage.setItem(EXITED_KEY, "1");
    };
    // Browsers only allow full screen after a click or key press, so it starts with the first click on the page.
    const wantsAuto = localStorage.getItem(AUTO_FULLSCREEN_KEY) !== "off" && !mq.matches && !sessionStorage.getItem(EXITED_KEY) && document.fullscreenEnabled;
    const enter = () => {
      document.removeEventListener("pointerdown", enter, true);
      if (!document.fullscreenElement && !sessionStorage.getItem(EXITED_KEY)) document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    };
    if (wantsAuto) document.addEventListener("pointerdown", enter, true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      document.removeEventListener("fullscreenchange", onFull);
      document.removeEventListener("pointerdown", enter, true);
    };
  }, []);

  const doInstall = async () => {
    if (install) {
      await install.prompt();
      const { outcome } = await install.userChoice;
      if (outcome === "accepted") setInstall(null);
      return;
    }
    const safari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
    toast.info(safari ? "In Safari, choose File › Add to Dock. Sendable then opens in its own window." : "In Chrome or Edge, open the browser menu and choose Install Sendable (or Cast, save and share › Install page as app).", { duration: 9000 });
  };

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        sessionStorage.removeItem(EXITED_KEY);
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      }
    } catch {
      toast.error("This browser blocked full screen. Try installing Sendable as an app instead.");
    }
  };

  return (
    <>
      {!standalone && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={doInstall} aria-label="Install as an app" data-testid="install-app"><Download className="size-4" /></Button>
          </TooltipTrigger>
          <TooltipContent>Install as an app (opens in its own window, no browser bars)</TooltipContent>
        </Tooltip>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon-sm" onClick={toggleFull} aria-label={full ? "Exit full screen" : "Full screen"} data-testid="fullscreen">{full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</Button>
        </TooltipTrigger>
        <TooltipContent>{full ? "Exit full screen (Esc)" : "Full screen"}</TooltipContent>
      </Tooltip>
    </>
  );
}
