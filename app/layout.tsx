import type { Metadata, Viewport } from "next";
import "./globals.css";
import { HandoffClaim } from "@/components/HandoffClaim";
import { APP_NAME, APP_SLOGAN } from "@/lib/config";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_SLOGAN,
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F2F7" },
    { media: "(prefers-color-scheme: dark)", color: "#14161B" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <head>
        {/* Sets data-theme before first paint. Reads only the cookie, so the layout stays static. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {children}
        <HandoffClaim />
      </body>
    </html>
  );
}
