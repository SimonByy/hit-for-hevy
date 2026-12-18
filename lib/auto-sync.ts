/** Starting the HIT Health Shortcut from the app, so nobody has to set up a Shortcuts automation. */

export const SHORTCUT_CONNECTED_KEY = "hit_shortcut_connected";
export const LAST_SYNC_ATTEMPT_KEY = "hit_last_sync_attempt";
/** Don't start the Shortcut again within this time (it also checks itself whether there is new data). */
export const SYNC_COOLDOWN_MS = 30 * 60 * 1000;

/**
 * shortcuts:// link that runs HIT Health. Input (the token) only for the first connect. A return link
 * only outside the Home Screen app: iOS opens https links in Safari, not in the installed web app.
 */
export function shortcutUrl(opts: { token?: string; returnTo?: string }): string {
  const params = new URLSearchParams({ name: "HIT Health" });
  if (opts.token) {
    params.set("input", "text");
    params.set("text", opts.token);
  }
  if (opts.returnTo) params.set("x-success", opts.returnTo);
  const base = opts.returnTo ? "shortcuts://x-callback-url/run-shortcut" : "shortcuts://run-shortcut";
  return `${base}?${params.toString().replace(/\+/g, "%20")}`;
}

/** Whether Today should start the Shortcut now: connected, no data for last night yet, not tried recently. */
export function shouldAutoSync(input: {
  connected: boolean;
  hasTodayData: boolean;
  lastAttempt: number | null;
  now: number;
}): boolean {
  if (!input.connected || input.hasTodayData) return false;
  return input.lastAttempt === null || input.now - input.lastAttempt >= SYNC_COOLDOWN_MS;
}
