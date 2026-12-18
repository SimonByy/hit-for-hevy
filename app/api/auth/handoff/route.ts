import { io } from "next/cache";
import { HANDOFF_TTL_MS, parseHandoffSecret, sha256Hex } from "@/lib/auth-handoff";
import { assertSameOrigin, jsonError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { createSession } from "@/lib/session-server";

const MAX_BODY_CHARS = 256;

/**
 * The home-screen app claims the session that the Safari login created. The body holds the
 * one-time secret; only its hash is stored. A valid secret is used once.
 */
export async function POST(request: Request) {
  const sameOrigin = assertSameOrigin(request);
  if (sameOrigin) {
    return sameOrigin;
  }

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) {
    return jsonError(413, "too_large", "Request is too large.");
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  const secret = typeof body === "object" && body !== null ? parseHandoffSecret((body as Record<string, unknown>).secret) : null;
  if (secret === null) {
    return jsonError(400, "bad_request", "Invalid request.");
  }

  // The clock is read below: keep it out of the prerendered shell (cacheComponents).
  await io();
  const handoffHash = await sha256Hex(secret);
  const cutoff = new Date(Date.now() - HANDOFF_TTL_MS).toISOString();

  const { data, error } = await getDb()
    .from("login_handoffs")
    .update({ used_at: new Date().toISOString() })
    .eq("handoff_hash", handoffHash)
    .is("used_at", null)
    .not("approved_at", "is", null)
    .gte("created_at", cutoff)
    .select("user_id");

  if (error || !data || data.length === 0) {
    return jsonError(404, "not_ready", "Not ready yet.");
  }

  // Sets the session cookie in this browser context: the home-screen app.
  await createSession(data[0].user_id);
  return Response.json({ ok: true });
}
