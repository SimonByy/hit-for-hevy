import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { loadTodayContext, targetOptionsOf } from "@/lib/today-server";
import { EDIT_LIMITS, SetEditError } from "@/lib/edits";
import { applyTargets, writeErrorResponse } from "@/lib/write-server";

const setEdit = z.object({
  exercise: z.number().int().min(0).max(200),
  set: z.number().int().min(0).max(200),
  weightKg: z.number().finite().min(0).max(EDIT_LIMITS.maxWeightKg).nullable(),
  reps: z.number().int().min(1).max(EDIT_LIMITS.maxReps),
});

const applyBody = z.object({
  routineId: z.string().min(1).max(200),
  /** Targets the user changed by hand on Today. Optional; empty means the computed targets. */
  edits: z.array(setEdit).max(EDIT_LIMITS.maxEdits).default([]),
});

export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = applyBody.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the routine and try again.");
  }
  const { routineId, edits } = parsed.data;

  try {
    // The workout of today in the rotation and the same options Today uses.
    const ctx = await loadTodayContext(userId);
    if (ctx.hevyError !== null) throw ctx.hevyError;
    if (ctx.plan.routineId !== routineId) {
      return jsonError(400, "not_today", "That routine isn't the workout of today.");
    }

    const result = await applyTargets(userId, routineId, targetOptionsOf(ctx), edits);
    return Response.json(result);
  } catch (error) {
    if (error instanceof SetEditError) {
      return jsonError(400, "invalid_edit", "Your routine changed in Hevy. Reload Today and try again.");
    }
    return writeErrorResponse(error);
  }
}
