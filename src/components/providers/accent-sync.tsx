"use client";
import * as React from "react";
import { setAccentClient, type AccentId } from "@/lib/theme/accents";

export function AccentSync({ accent }: { accent: AccentId }) {
  React.useEffect(() => setAccentClient(accent), [accent]);
  return null;
}
