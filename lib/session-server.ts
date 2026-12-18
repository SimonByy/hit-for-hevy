import "server-only";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { getEnv } from "@/lib/env";
import { signSession, verifySession } from "@/lib/session";

export const SESSION_COOKIE = "hit_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

function sessionSecret(): Buffer {
  return Buffer.from(getEnv().SESSION_SECRET, "base64");
}

/** Sets the signed session cookie for a user. Works in Route Handlers. */
export async function createSession(uid: string): Promise<void> {
  const exp = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const token = signSession({ uid, exp }, sessionSecret());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/** Returns the user id of the current session, or null when there is no valid session. */
export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }
  // The expiry check reads the clock: keep it out of the prerendered shell (cacheComponents).
  await io();
  const payload = verifySession(token, sessionSecret(), Date.now());
  return payload?.uid ?? null;
}

/** Removes the session cookie. Works in Route Handlers. */
export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
