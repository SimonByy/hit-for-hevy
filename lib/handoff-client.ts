import { HANDOFF_STORAGE_KEY, HANDOFF_TTL_MS, isFresh } from "@/lib/auth-handoff";

/** A login started on this device: the one-time secret stays here; only its hash went to the server. */
export type StoredHandoff = { secret: string; createdAt: number };

export const HANDOFF_CHANGE_EVENT = "hit-handoff-change";

export function readStoredHandoff(): StoredHandoff | null {
  try {
    const raw = window.localStorage.getItem(HANDOFF_STORAGE_KEY);
    if (raw === null) {
      return null;
    }
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null) {
      const { secret, createdAt } = value as Record<string, unknown>;
      if (typeof secret === "string" && typeof createdAt === "number") {
        return { secret, createdAt };
      }
    }
  } catch {
    // Unreadable storage counts as no pending login.
  }
  return null;
}

/** True while a login started from this device is younger than the handoff ttl. */
export function isHandoffPending(): boolean {
  const stored = readStoredHandoff();
  return stored !== null && isFresh(stored.createdAt, HANDOFF_TTL_MS, Date.now());
}

export function subscribeHandoff(onChange: () => void): () => void {
  window.addEventListener(HANDOFF_CHANGE_EVENT, onChange);
  return () => window.removeEventListener(HANDOFF_CHANGE_EVENT, onChange);
}

export function notifyHandoffChange() {
  window.dispatchEvent(new Event(HANDOFF_CHANGE_EVENT));
}
