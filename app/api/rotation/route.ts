import { z } from "zod";
import { assertSameOrigin, jsonError, mapHevyError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { listRoutines } from "@/lib/hevy/client";
import { loadSlots, saveSlots } from "@/lib/rotation-server";
import { MAX_SLOTS, type Slot } from "@/lib/rotation";

/** Routine ids in order; null is a rest day. Names come from Hevy, not from the client. */
const body = z.object({ slots: z.array(z.string().min(1).max(200).nullable()).max(MAX_SLOTS) });

export async function GET() {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  try {
    return Response.json({ slots: await loadSlots(userId) });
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
  if (!parsed.success) return jsonError(400, "invalid_body", "Check the rotation and try again.");

  const { data: settings, error } = await getDb().from("settings").select("folder_id").eq("user_id", userId).maybeSingle();
  if (error) return jsonError(500, "server_error", "Could not save the rotation. Try again.");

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
  for (const routineId of parsed.data.slots) {
    const title = routineId === null ? "" : titles.get(routineId);
    if (title === undefined) return jsonError(400, "unknown_routine", "One of the routines was not found in Hevy.");
    slots.push({ routineId, title });
  }
  if (!(await saveSlots(userId, slots))) return jsonError(500, "server_error", "Could not save the rotation. Try again.");
  return Response.json({ slots });
}
