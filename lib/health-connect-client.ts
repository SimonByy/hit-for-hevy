import { apiRequest, type ApiResult } from "@/lib/client-api";

type Key = { token: string };

/**
 * A new key from `url`. When the user was not connected yet, connects first: these buttons sit under the
 * text that says what is kept and for how long, so tapping one is the consent.
 */
async function keyFrom(url: string): Promise<ApiResult<Key>> {
  const first = await apiRequest<Key>(url, { method: "POST" });
  if (first.ok || first.code !== "not_connected") return first;
  const connected = await apiRequest<Key>("/api/health/connect", { method: "POST", body: { consent: true } });
  return connected.ok ? apiRequest<Key>(url, { method: "POST" }) : connected;
}

/** Key for one start of the iPhone Shortcut, connecting the user if needed. */
export const connectShortcutKey = () => keyFrom("/api/health/shortcut-key");

/** Key for Life Dashboard (Android or iPhone). Replaces the previous one; the Shortcut has its own. */
export const connectAppKey = () => keyFrom("/api/health/rotate");
