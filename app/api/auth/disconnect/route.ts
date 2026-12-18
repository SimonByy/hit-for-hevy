import { assertSameOrigin, jsonError, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { clearSession } from "@/lib/session-server";

export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const { error } = await getDb().from("users").delete().eq("id", userId);
  if (error) {
    return jsonError(500, "server_error", "Could not delete your data. Try again.");
  }

  await clearSession();
  return Response.json({ ok: true });
}
