import "server-only";
import { headers } from "next/headers";

/** "Chrome on macOS" style summary of a user agent. */
export function describeDevice(ua: string): string {
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

/** Device and rough location (from the host's geo headers) for the admin activity log. No IP address is kept. */
export async function requestInfo(): Promise<{ device: string; location: string | null }> {
  const h = await headers();
  const city = h.get("x-vercel-ip-city");
  const country = h.get("x-vercel-ip-country");
  let place = city ? decodeURIComponent(city) : "";
  if (country) place = place ? `${place}, ${country}` : country;
  return { device: describeDevice(h.get("user-agent") ?? ""), location: place || null };
}
