import { cookies } from "next/headers";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { buildAuthorizeUrl } from "@/lib/hevy/oauth";
import { redirectUri } from "@/lib/hevy/config";
import { newSecret, parseHandoffHashParam, sha256Hex } from "@/lib/auth-handoff";

export const OAUTH_STATE_COOKIE = "hit_oauth_state";

const STALE_STATE_MS = 60 * 60 * 1000;

export async function GET(request: Request) {
  // Reading cookies first makes this request dynamic, so the clock reads below are allowed.
  const store = await cookies();
  const handoffHash = parseHandoffHashParam(new URL(request.url).searchParams.get("h"));

  const state = newSecret();
  const url = buildAuthorizeUrl({
    clientId: getEnv().HEVY_CLIENT_ID,
    redirectUri: redirectUri(),
    state,
  });

  // Normal browsers keep the state in this cookie.
  store.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth",
    maxAge: 600,
  });

  // The state is also kept on the server. The Hevy login may finish in another browser context
  // (iOS Safari), which cannot see this cookie. If the insert fails, the cookie alone still works
  // in a normal browser.
  const db = getDb();
  await db
    .from("oauth_states")
    .insert({ state_hash: await sha256Hex(state), handoff_hash: handoffHash });

  // Best effort cleanup of old states.
  await db
    .from("oauth_states")
    .delete()
    .lt("created_at", new Date(Date.now() - STALE_STATE_MS).toISOString());

  return new Response(null, { status: 302, headers: { Location: url } });
}
