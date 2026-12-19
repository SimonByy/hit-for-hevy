import { z } from "zod";
import { assertSameOrigin, jsonError, mapHevyError, readJson, requireUser } from "@/lib/api";
import { isValidTimeZone } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { keepRoutines, type Slot } from "@/lib/rotation";
import { loadSlots } from "@/lib/rotation-server";
import { listRoutines } from "@/lib/hevy/client";

const SETTINGS_COLUMNS =
  "goal, unit, rep_min, rep_max, weight_step_kg, folder_id, folder_title, onboarded_at, updated_at";

const reps = z.number().int().min(1).max(100);

const settingsPatch = z.object({
  goal: z.enum(["cut", "maintain", "bulk"]).optional(),
  unit: z.enum(["kg", "lb"]).optional(),
  rep_min: reps.optional(),
  rep_max: reps.optional(),
  weight_step_kg: z.number().positive().max(50).optional(),
  folder_id: z.number().int().nullable().optional(),
  folder_title: z.string().max(200).nullable().optional(),
  timezone: z
    .string()
    .min(1)
    .max(64)
    .refine(isValidTimeZone, "Unknown time zone.")
    .optional(),
});

export async function GET() {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const db = getDb();
  const { data, error } = await db
    .from("settings")
    .select(SETTINGS_COLUMNS)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    return jsonError(500, "server_error", "Could not load settings. Try again.");
  }
  if (!data) {
    return jsonError(404, "not_found", "Settings not found.");
  }

  const { data: user, error: userError } = await db
    .from("users")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  if (userError || !user) {
    return jsonError(500, "server_error", "Could not load settings. Try again.");
  }
  return Response.json({ settings: { ...data, timezone: user.timezone } });
}

export async function PUT(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = settingsPatch.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the values and try again.");
  }
  const { timezone, ...patch } = parsed.data;

  const db = getDb();
  const { data: current, error: readError } = await db
    .from("settings")
    .select("rep_min, rep_max, folder_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) {
    return jsonError(500, "server_error", "Could not save settings. Try again.");
  }
  if (!current) {
    return jsonError(404, "not_found", "Settings not found.");
  }

  const repMin = patch.rep_min ?? current.rep_min;
  const repMax = patch.rep_max ?? current.rep_max;
  if (repMin > repMax) {
    return jsonError(400, "invalid_reps", "Minimum reps can't be higher than maximum reps.");
  }

  if (timezone !== undefined) {
    const { error: tzError } = await db
      .from("users")
      .update({ timezone, updated_at: new Date().toISOString() })
      .eq("id", userId);
    if (tzError) {
      return jsonError(500, "server_error", "Could not save settings. Try again.");
    }
  }

  // A new folder: workouts outside it leave the rotation, in the same request.
  let rotation: Slot[] | undefined;
  if (patch.folder_id !== undefined && patch.folder_id !== null && patch.folder_id !== current.folder_id) {
    let routines;
    try {
      routines = await listRoutines(userId);
    } catch (error) {
      return mapHevyError(error);
    }
    const inFolder = new Set(routines.filter((routine) => routine.folder_id === patch.folder_id).map((routine) => routine.id));
    try {
      rotation = keepRoutines(await loadSlots(userId), inFolder);
    } catch {
      return jsonError(500, "server_error", "Could not save settings. Try again.");
    }
  }

  const { data, error } = await db
    .from("settings")
    .update({ ...patch, ...(rotation === undefined ? {} : { rotation }), updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .select(SETTINGS_COLUMNS)
    .single();
  if (error || !data) {
    return jsonError(500, "server_error", "Could not save settings. Try again.");
  }
  return Response.json({ settings: data });
}
