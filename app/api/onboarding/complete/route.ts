import { assertSameOrigin, jsonError, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const db = getDb();
  const { data: settings, error: settingsError } = await db
    .from("settings")
    .select("goal, folder_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (settingsError) {
    return jsonError(500, "server_error", "Could not finish setup. Try again.");
  }

  const { count, error: countError } = await db
    .from("weekly_schedule")
    .select("weekday", { count: "exact", head: true })
    .eq("user_id", userId);
  if (countError) {
    return jsonError(500, "server_error", "Could not finish setup. Try again.");
  }

  if (!settings || !settings.goal || settings.folder_id === null || !count || count < 1) {
    return jsonError(400, "onboarding_incomplete", "Set a goal, a routine folder and at least one training day first.");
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
