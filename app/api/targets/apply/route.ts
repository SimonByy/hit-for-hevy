import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { loadTodayContext, targetOptionsOf } from "@/lib/today-server";
import { applyTargets, writeErrorResponse } from "@/lib/write-server";

const applyBody = z.object({
  routineId: z.string().min(1).max(200),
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
  const { routineId } = parsed.data;

  try {
    // The effective routine of today (after moves and skips) and the same options Today uses.
    const ctx = await loadTodayContext(userId);
    if (ctx.plan.routineId !== routineId) {
      return jsonError(400, "not_today", "That routine isn't scheduled for today.");
    }

    const result = await applyTargets(userId, routineId, targetOptionsOf(ctx));
    return Response.json(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
