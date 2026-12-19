import { shortcutUrl } from "@/lib/auto-sync";
import { apiRequest } from "@/lib/client-api";
import { connectShortcutKey } from "@/lib/health-connect-client";

/**
 * Starts the HIT Health Shortcut with a fresh key as its input, so the Shortcut never has to keep
 * anything on the iPhone. Returns an error message, or null once the Shortcuts app is opened.
 * connect: the user taps Connect in the setup, so a missing connection is made first.
 */
export async function startShortcut({
  returnToToday,
  connect = false,
}: {
  returnToToday: boolean;
  connect?: boolean;
}): Promise<string | null> {
  const result = connect
    ? await connectShortcutKey()
    : await apiRequest<{ token: string }>("/api/health/shortcut-key", { method: "POST" });
  if (!result.ok) return result.message;
  // iOS opens https return links in Safari, so the Home Screen app goes without one.
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const returnTo = returnToToday && !standalone ? `${window.location.origin}/today` : undefined;
  window.location.href = shortcutUrl({ token: result.data.token, returnTo });
  return null;
}
