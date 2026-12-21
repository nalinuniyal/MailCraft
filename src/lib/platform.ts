"use client";
import { useSyncExternalStore } from "react";

/** True on macOS, iPadOS and iOS, where shortcuts use ⌘ instead of Ctrl. */
export function detectMac(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = nav.userAgentData?.platform || navigator.platform || navigator.userAgent;
  return /mac|iphone|ipad|ipod/i.test(p);
}

const noop = () => () => {};

/** Platform for rendering shortcut hints. The server renders the Windows form, then the client corrects it after hydration. */
export function useIsMac(): boolean {
  return useSyncExternalStore(noop, detectMac, () => false);
}

/** Named shortcuts with the keys each platform actually uses (Monaco's defaults where it's the editor). */
export const SHORTCUTS = {
  save: { mac: "⌘S", win: "Ctrl+S" },
  undo: { mac: "⌘Z", win: "Ctrl+Z" },
  redo: { mac: "⇧⌘Z", win: "Ctrl+Y" },
  find: { mac: "⌘F", win: "Ctrl+F" },
  replace: { mac: "⌥⌘F", win: "Ctrl+H" },
  format: { mac: "⇧⌥F", win: "Shift+Alt+F" },
  sidebar: { mac: "⌘B", win: "Ctrl+B" },
  delete: { mac: "⌫", win: "Delete" },
} as const;

export type ShortcutName = keyof typeof SHORTCUTS;

export function useShortcut() {
  const mac = useIsMac();
  return (name: ShortcutName) => SHORTCUTS[name][mac ? "mac" : "win"];
}
