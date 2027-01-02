/** Hevy allows 20 routine changes per 5 minutes per account and doesn't say when it is free again (D5). */
export const HEVY_WAIT_MS = 5 * 60_000;
/** A phone that was locked longer than this: the user has moved on, so nothing is written by itself. */
const TOO_LATE_MS = 60 * 60_000;

/** What to do while waiting until `retryAt`. */
export function hevyWaitStep(retryAt: number, now: number): "wait" | "retry" | "expired" {
  if (now < retryAt) return "wait";
  return now - retryAt > TOO_LATE_MS ? "expired" : "retry";
}

/** Time left as "4:05". */
export function waitClock(leftMs: number): string {
  const seconds = Math.max(0, Math.ceil(leftMs / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
