/**
 * Email clients Sendable can simulate.
 *
 * Every simulation is built from documented, deterministic behaviour:
 * Can I Email support data (CSS a client does not support is removed),
 * Outlook conditional comments, Gmail clipping and <style> limits, and each
 * client's known dark-mode approach. They are NOT screenshots from the real
 * clients: real engines (for example Outlook's Word renderer) can still differ.
 * Use "Send test" to see the email in real inboxes.
 */
export type DarkBehaviour = "none" | "media" | "partial" | "full";
export type ClientGroup = "Desktop apps" | "Webmail" | "Mobile apps";

export interface EmailClient {
  id: string;
  label: string;
  family: string;
  platform: string;
  group: ClientGroup;
  width: number;
  /** How the client applies dark mode to email content. */
  dark: DarkBehaviour;
  /** Resolves <!--[if mso]> like Outlook for Windows (Word engine). */
  mso?: boolean;
  /** Clips at ~102 KB and applies Gmail's <style> limits. */
  gmail?: boolean;
  /** Pick Can I Email results for this version key prefix when several engines share a family/platform. */
  versionFilter?: (key: string) => boolean;
}

const WORD_ENGINE = (k: string) => /^\d{4}$/.test(k) && Number(k) <= 2021;

export const EMAIL_CLIENTS: EmailClient[] = [
  { id: "apple-mail-macos", label: "Apple Mail · macOS", family: "apple-mail", platform: "macos", group: "Desktop apps", width: 800, dark: "media" },
  { id: "outlook-windows", label: "Outlook · Windows (classic)", family: "outlook", platform: "windows", group: "Desktop apps", width: 800, dark: "partial", mso: true, versionFilter: WORD_ENGINE },
  // The new Outlook for Windows renders with the same engine as Outlook.com.
  { id: "outlook-windows-new", label: "Outlook · Windows (new)", family: "outlook", platform: "outlook-com", group: "Desktop apps", width: 800, dark: "partial" },
  { id: "outlook-macos", label: "Outlook · macOS", family: "outlook", platform: "macos", group: "Desktop apps", width: 800, dark: "media" },
  { id: "windows-mail", label: "Windows Mail", family: "outlook", platform: "windows-mail", group: "Desktop apps", width: 800, dark: "partial" },
  { id: "thunderbird", label: "Thunderbird", family: "thunderbird", platform: "macos", group: "Desktop apps", width: 800, dark: "none" },

  { id: "gmail-web", label: "Gmail · Web", family: "gmail", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none", gmail: true },
  { id: "gmail-other", label: "Gmail · non-Google accounts", family: "gmail", platform: "mobile-webmail", group: "Webmail", width: 390, dark: "none", gmail: true },
  { id: "outlook-com", label: "Outlook.com", family: "outlook", platform: "outlook-com", group: "Webmail", width: 800, dark: "partial" },
  { id: "yahoo-web", label: "Yahoo Mail · Web", family: "yahoo", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "aol-web", label: "AOL Mail · Web", family: "aol", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "proton-web", label: "Proton Mail · Web", family: "protonmail", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "fastmail", label: "Fastmail", family: "fastmail", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "hey", label: "HEY", family: "hey", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "gmx", label: "GMX", family: "gmx", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "web-de", label: "WEB.DE", family: "web-de", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "orange", label: "Orange", family: "orange", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },
  { id: "mail-ru", label: "Mail.ru", family: "mail-ru", platform: "desktop-webmail", group: "Webmail", width: 800, dark: "none" },

  { id: "apple-mail-ios", label: "Apple Mail · iPhone", family: "apple-mail", platform: "ios", group: "Mobile apps", width: 390, dark: "media" },
  { id: "gmail-ios", label: "Gmail · iPhone", family: "gmail", platform: "ios", group: "Mobile apps", width: 390, dark: "full", gmail: true },
  { id: "gmail-android", label: "Gmail · Android", family: "gmail", platform: "android", group: "Mobile apps", width: 412, dark: "partial", gmail: true },
  { id: "outlook-ios", label: "Outlook · iPhone", family: "outlook", platform: "ios", group: "Mobile apps", width: 390, dark: "partial" },
  { id: "outlook-android", label: "Outlook · Android", family: "outlook", platform: "android", group: "Mobile apps", width: 412, dark: "partial" },
  { id: "yahoo-ios", label: "Yahoo Mail · iPhone", family: "yahoo", platform: "ios", group: "Mobile apps", width: 390, dark: "partial" },
  { id: "yahoo-android", label: "Yahoo Mail · Android", family: "yahoo", platform: "android", group: "Mobile apps", width: 412, dark: "partial" },
  { id: "samsung-email", label: "Samsung Email", family: "samsung-email", platform: "android", group: "Mobile apps", width: 412, dark: "media" },
  { id: "proton-ios", label: "Proton Mail · iPhone", family: "protonmail", platform: "ios", group: "Mobile apps", width: 390, dark: "none" },
];

export const CLIENT_GROUPS: ClientGroup[] = ["Desktop apps", "Webmail", "Mobile apps"];

/** A short, sensible default set for the preview grid. */
export const DEFAULT_GRID = ["apple-mail-macos", "outlook-windows", "outlook-com", "gmail-web", "apple-mail-ios", "gmail-ios", "gmail-android", "outlook-ios", "yahoo-web", "samsung-email"];

export function getClient(id: string) {
  return EMAIL_CLIENTS.find((c) => c.id === id);
}

export const DARK_LABEL: Record<DarkBehaviour, string> = {
  none: "No dark mode for email content",
  media: "Uses your prefers-color-scheme styles",
  partial: "Partial colour inversion (light backgrounds darkened, dark text lightened)",
  full: "Full colour inversion",
};
