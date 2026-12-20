export const ACCENTS = [
  { id: "indigo", label: "Indigo", swatch: "#4f46e5" },
  { id: "violet", label: "Violet", swatch: "#7c3aed" },
  { id: "blue", label: "Blue", swatch: "#2563eb" },
  { id: "sky", label: "Sky", swatch: "#0284c7" },
  { id: "teal", label: "Teal", swatch: "#0f9488" },
  { id: "emerald", label: "Emerald", swatch: "#059669" },
  { id: "amber", label: "Amber", swatch: "#b45309" },
  { id: "orange", label: "Orange", swatch: "#ea580c" },
  { id: "rose", label: "Rose", swatch: "#e11d48" },
  { id: "slate", label: "Graphite", swatch: "#475569" },
] as const;
export type AccentId = (typeof ACCENTS)[number]["id"];
export const DEFAULT_ACCENT: AccentId = "indigo";
export const ACCENT_COOKIE = "sendable_accent";
export function isAccent(v: unknown): v is AccentId {
  return typeof v === "string" && ACCENTS.some((a) => a.id === v);
}
export function setAccentClient(id: AccentId) {
  document.documentElement.dataset.accent = id;
  document.cookie = `${ACCENT_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
}
