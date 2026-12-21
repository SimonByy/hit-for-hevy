import { z } from "zod";
import { assertSameOrigin, jsonError, mapHevyError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { listRoutines } from "@/lib/hevy/client";
import { loadPlanSettings, loadRotationState, savePlan } from "@/lib/rotation-server";
import { MAX_SLOTS, WEEK_DAYS, weekFrom, type Slot } from "@/lib/rotation";
import { loadTimezone, readClock } from "@/lib/targets-server";

const SAVE_ERROR = "Could not save your plan. Try again.";

/** Routine ids in order; null is a rest day. Names come from Hevy, not from the client. */
const steps = z.array(z.string().min(1).max(200).nullable());
const body = z.union([
  z.object({ slots: steps.max(MAX_SLOTS) }).strict(),
  /** Fixed days, Monday first. */
  z.object({ week: steps.length(WEEK_DAYS) }).strict(),
  z.object({ mode: z.enum(["rotation", "week"]) }).strict(),
]);

export async function GET() {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  try {
    const { mode, rotation, week } = await loadPlanSettings(userId);
    return Response.json({ mode, slots: rotation, week });
  } catch {
    return jsonError(500, "server_error", "Could not load the rotation. Try again.");
  }
}

export async function PUT(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;
  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", "Check your plan and try again.");
  if ("mode" in parsed.data) return switchMode(userId, parsed.data.mode);

  const { data: settings, error } = await getDb().from("settings").select("folder_id").eq("user_id", userId).maybeSingle();
  if (error) return jsonError(500, "server_error", SAVE_ERROR);

  let routines;
  try {
    routines = await listRoutines(userId);
  } catch (e) {
    return mapHevyError(e);
  }
  const folderId = settings?.folder_id ?? null;
  const titles = new Map(
    routines.filter((routine) => folderId === null || routine.folder_id === folderId).map((routine) => [routine.id, routine.title.trim()]),
  );
  const slots: Slot[] = [];
  for (const routineId of "slots" in parsed.data ? parsed.data.slots : parsed.data.week) {
    const title = routineId === null ? "" : titles.get(routineId);
    if (title === undefined) return jsonError(400, "unknown_routine", "One of the routines was not found in Hevy.");
    slots.push({ routineId, title });
  }
  const saved = await savePlan(userId, "slots" in parsed.data ? { rotation: slots } : { week: slots });
  return saved ? Response.json({ slots }) : jsonError(500, "server_error", SAVE_ERROR);
}

/** The other one is kept, so switching back loses nothing. The first time, the week starts as the rotation has it. */
async function switchMode(userId: string, mode: "rotation" | "week"): Promise<Response> {
  try {
    const plan = await loadPlanSettings(userId);
    let week: Slot[] | undefined;
    if (mode === "week" && plan.week.length === 0) {
      const timezone = await loadTimezone(userId);
      const { localDate: today } = await readClock(timezone);
      const state = await loadRotationState(userId, timezone, today);
      if (state.hevyError !== null) return mapHevyError(state.hevyError);
      week = weekFrom(state.days, today);
    }
    return (await savePlan(userId, { mode, week })) ? Response.json({ mode }) : jsonError(500, "server_error", SAVE_ERROR);
  } catch {
    return jsonError(500, "server_error", SAVE_ERROR);
  }
}
