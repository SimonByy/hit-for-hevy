import { assertSameOrigin, jsonError, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { parseSlots } from "@/lib/rotation";

export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const db = getDb();
  const { data: settings, error: settingsError } = await db
    .from("settings")
    .select("goal, folder_id, rotation")
    .eq("user_id", userId)
    .maybeSingle();
  if (settingsError) {
    return jsonError(500, "server_error", "Could not finish setup. Try again.");
  }

  if (!settings || !settings.goal || settings.folder_id === null || !parseSlots(settings.rotation).some((slot) => slot.routineId !== null)) {
    return jsonError(400, "onboarding_incomplete", "Set a goal, a routine folder and at least one workout first.");
  }

  const { error } = await db
    .from("settings")
    .update({ onboarded_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) {
    return jsonError(500, "server_error", "Could not finish setup. Try again.");
  }
  return Response.json({ ok: true });
}
