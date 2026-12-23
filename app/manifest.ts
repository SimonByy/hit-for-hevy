import type { MetadataRoute } from "next";
import { APP_NAME, APP_SLOGAN } from "@/lib/config";
import { THEME_COLORS } from "@/lib/theme";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: "HIT",
    description: APP_SLOGAN,
    start_url: "/",
    display: "standalone",
    background_color: THEME_COLORS.glass.light,
    theme_color: THEME_COLORS.glass.light,
    icons: [
      { src: "/icon-192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
