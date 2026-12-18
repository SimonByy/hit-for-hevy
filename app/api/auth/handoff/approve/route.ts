import { io } from "next/cache";
import { HANDOFF_TTL_MS, parseHandoffHashParam } from "@/lib/auth-handoff";
import { assertSameOrigin, jsonError, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";

/**
 * Approves handing this login over to the Home Screen app. Runs in the Safari window where the
 * Hevy login happened (it has that session), so a login link someone forwarded can't hand a
 * session to them without this deliberate tap.
 */
export async function POST(request: Request) {
  const sameOrigin = assertSameOrigin(request);
  if (sameOrigin) return sameOrigin;
  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const text = await request.text();
  if (text.length > 256) return jsonError(413, "too_large", "Request is too large.");
  let hash: string | null = null;
  try {
    hash = parseHandoffHashParam(String((JSON.parse(text) as { h?: unknown }).h ?? ""));
  } catch {
    hash = null;
  }
  if (hash === null) return jsonError(400, "bad_request", "Invalid request.");

  await io();
  const cutoff = new Date(Date.now() - HANDOFF_TTL_MS).toISOString();
  const { data, error } = await getDb()
    .from("login_handoffs")
    .update({ approved_at: new Date().toISOString() })
    .eq("handoff_hash", hash)
    .eq("user_id", userId)
    .is("used_at", null)
    .gte("created_at", cutoff)
    .select("handoff_hash");
  if (error || !data || data.length === 0) {
    return jsonError(404, "expired", "This sign-in has expired. Start again in the app.");
  }
  return Response.json({ ok: true });
}
