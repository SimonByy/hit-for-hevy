import { shortcutUrl } from "@/lib/auto-sync";
import { apiRequest } from "@/lib/client-api";

/**
 * Starts the HIT Health Shortcut with a fresh key as its input, so the Shortcut never has to keep
 * anything on the iPhone. Returns an error message, or null once the Shortcuts app is opened.
 */
export async function startShortcut({ returnToToday }: { returnToToday: boolean }): Promise<string | null> {
  const result = await apiRequest<{ token: string }>("/api/health/shortcut-key", { method: "POST" });
  if (!result.ok) return result.message;
  // iOS opens https return links in Safari, so the Home Screen app goes without one.
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const returnTo = returnToToday && !standalone ? `${window.location.origin}/today` : undefined;
  window.location.href = shortcutUrl({ token: result.data.token, returnTo });
  return null;
}
