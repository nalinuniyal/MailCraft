"use client";
import * as React from "react";

/** True while the media query matches. False during server render and the first paint. */
export function useMediaQuery(query: string) {
  const subscribe = React.useCallback((cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener("change", cb);
    return () => m.removeEventListener("change", cb);
  }, [query]);
  return React.useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
