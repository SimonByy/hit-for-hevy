/**
 * Helpers for the login handoff. The home-screen app on iOS cannot receive the Hevy login
 * cookies, so the login finishes in another browser context and the app picks up its session
 * with a one-time secret. Pure and isomorphic: used by route handlers and by the browser.
 */

export const STATE_TTL_MS = 10 * 60 * 1000;
export const HANDOFF_TTL_MS = 10 * 60 * 1000;
/** localStorage key holding { secret, createdAt } while a login started from this device is pending. */
export const HANDOFF_STORAGE_KEY = "hit_handoff";

const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const HASH_PATTERN = /^[0-9a-f]{64}$/i;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A new random secret: 32 bytes as base64url, 43 characters. */
export function newSecret(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

/** SHA-256 of a string as 64 lowercase hex characters. */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** True when createdAt is not in the future and is younger than ttlMs. Times are epoch milliseconds. */
export function isFresh(createdAt: number, ttlMs: number, now: number): boolean {
  const age = now - createdAt;
  return age >= 0 && age < ttlMs;
}

/** The `h` query parameter of /api/auth/login: a SHA-256 hex digest, lowercased, or null when malformed. */
export function parseHandoffHashParam(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
    return null;
  }
  return value.toLowerCase();
}

/** The secret posted to /api/auth/handoff: exactly 43 base64url characters, or null. */
export function parseHandoffSecret(value: unknown): string | null {
  if (typeof value !== "string" || !SECRET_PATTERN.test(value)) {
    return null;
  }
  return value;
}
