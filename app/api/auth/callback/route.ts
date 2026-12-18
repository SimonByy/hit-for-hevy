import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { createSession } from "@/lib/session-server";
import { exchangeCode } from "@/lib/hevy/oauth";
import { encryptToken } from "@/lib/crypto";
import { STATE_TTL_MS, sha256Hex } from "@/lib/auth-handoff";

const STATE_COOKIE = "hit_oauth_state";

function appRedirect(path: string): Response {
  const location = new URL(path, getEnv().NEXT_PUBLIC_APP_URL).toString();
  return new Response(null, { status: 302, headers: { Location: location } });
}

function statesMatch(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const env = getEnv();
  const params = new URL(request.url).searchParams;

  const store = await cookies();
  const expectedState = store.get(STATE_COOKIE)?.value;
  // Expire the state cookie. It is single use.
  store.set(STATE_COOKIE, "", { path: "/api/auth", maxAge: 0, httpOnly: true, sameSite: "lax" });

  if (params.has("error")) {
    return appRedirect("/connect?error=denied");
  }

  const state = params.get("state");
  if (!state) {
    return appRedirect("/connect?error=state");
  }

  const db = getDb();
  const cookieMatches = expectedState !== undefined && statesMatch(expectedState, state);

  // Server-side state: valid once, within STATE_TTL_MS. Covers the iOS Safari case where the
  // state cookie is missing. The conditional update makes the check and the use one step.
  const { data: stateRows, error: stateError } = await db
    .from("oauth_states")
    .update({ used_at: new Date().toISOString() })
    .eq("state_hash", await sha256Hex(state))
    .is("used_at", null)
    .gte("created_at", new Date(Date.now() - STATE_TTL_MS).toISOString())
    .select("handoff_hash");

  const stateRow = stateError || !stateRows || stateRows.length === 0 ? null : stateRows[0];
  if (!cookieMatches && stateRow === null) {
    return appRedirect(stateError ? "/connect?error=server" : "/connect?error=state");
  }
  const handoffHash: string | null = stateRow === null ? null : stateRow.handoff_hash ?? null;

  const code = params.get("code");
  if (!code) {
    return appRedirect("/connect?error=exchange");
  }

  let tokens;
  try {
    tokens = await exchangeCode({
      code,
      clientId: env.HEVY_CLIENT_ID,
      clientSecret: env.HEVY_CLIENT_SECRET,
    });
  } catch {
    return appRedirect("/connect?error=exchange");
  }

  const key = Buffer.from(env.TOKEN_ENCRYPTION_KEY, "base64");
  const now = new Date().toISOString();

  const { data: user, error: userError } = await db
    .from("users")
    .upsert(
      {
        hevy_user_id: tokens.userId,
        hevy_username: tokens.username,
        access_token_enc: encryptToken(tokens.accessToken, key),
        refresh_token_enc: encryptToken(tokens.refreshToken, key),
        access_expires_at: new Date(Date.now() + tokens.expiresIn * 1000).toISOString(),
        refresh_lock_until: null,
        updated_at: now,
      },
      { onConflict: "hevy_user_id" },
    )
    .select("id")
    .single();
  if (userError || !user) {
    return appRedirect("/connect?error=server");
  }

  const { error: settingsError } = await db
    .from("settings")
    .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  if (settingsError) {
    return appRedirect("/connect?error=server");
  }

  const { error: readError } = await db.from("settings").select("onboarded_at").eq("user_id", user.id).single();
  if (readError) {
    return appRedirect("/connect?error=server");
  }

  await createSession(user.id);

  // The home-screen app is waiting for this login: it claims the session with the handoff secret.
  if (handoffHash !== null) {
    const { error: handoffError } = await db
      .from("login_handoffs")
      .upsert({ handoff_hash: handoffHash, user_id: user.id }, { onConflict: "handoff_hash" });
    if (handoffError) {
      return appRedirect("/connect?error=server");
    }
  }

  return appRedirect(handoffHash !== null ? `/connect/done?h=${handoffHash}` : "/connect/done");
}
