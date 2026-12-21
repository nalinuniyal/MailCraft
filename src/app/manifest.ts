import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

/** Lets browsers install Sendable as an app that opens in its own window, without tabs or the address bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: BRAND.name,
    short_name: BRAND.name,
    description: BRAND.description,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#fbfbf8",
    theme_color: "#4f46e5",
    categories: ["productivity", "developer", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
