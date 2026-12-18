import { z } from "zod";
import { assertSameOrigin, jsonError, mapHevyError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { listRoutines } from "@/lib/hevy/client";

const scheduleBody = z.object({
  days: z
    .array(
      z.object({
        weekday: z.number().int().min(1).max(7),
        routine_id: z.string().min(1),
        routine_title: z.string().max(200),
      }),
    )
    .max(7)
    .refine((days) => new Set(days.map((day) => day.weekday)).size === days.length, "Each weekday only once."),
});

export async function GET() {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const { data, error } = await getDb()
    .from("weekly_schedule")
    .select("weekday, routine_id, routine_title")
    .eq("user_id", userId)
    .order("weekday", { ascending: true });
  if (error) {
    return jsonError(500, "server_error", "Could not load the schedule. Try again.");
  }
  return Response.json({ days: data ?? [] });
}

export async function PUT(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = scheduleBody.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the schedule and try again.");
  }
  const { days } = parsed.data;

  const db = getDb();
  const { data: settings, error: settingsError } = await db
    .from("settings")
    .select("folder_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (settingsError) {
    return jsonError(500, "server_error", "Could not save the schedule. Try again.");
  }

  let routines;
  try {
    routines = await listRoutines(userId);
  } catch (error) {
    return mapHevyError(error);
  }

  const folderId = settings?.folder_id ?? null;
  const allowed = new Set(
    routines
      .filter((routine) => folderId === null || routine.folder_id === folderId)
      .map((routine) => routine.id),
  );
  if (days.some((day) => !allowed.has(day.routine_id))) {
    return jsonError(400, "unknown_routine", "One of the routines was not found in Hevy.");
  }

  // Upsert first, then delete the days that became rest days: a failure never empties the week.
  if (days.length > 0) {
    const { error: upsertError } = await db
      .from("weekly_schedule")
      .upsert(days.map((day) => ({ user_id: userId, ...day })), { onConflict: "user_id,weekday" });
    if (upsertError) {
      return jsonError(500, "server_error", "Could not save the schedule. Try again.");
    }
  }
  let removal = db.from("weekly_schedule").delete().eq("user_id", userId);
  if (days.length > 0) {
    removal = removal.not("weekday", "in", `(${days.map((day) => day.weekday).join(",")})`);
  }
  const { error: deleteError } = await removal;
  if (deleteError) {
    return jsonError(500, "server_error", "Could not save the schedule. Try again.");
  }
  return Response.json({ days });
}
