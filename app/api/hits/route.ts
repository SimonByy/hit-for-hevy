import { jsonError, mapHevyError, requireUser } from "@/lib/api";
import { dayOffset, isDateParam, workoutsOn } from "@/lib/days";
import { loadHitsOrSets } from "@/lib/hits-server";
import { WEEKS_BACK } from "@/lib/plan-days";
import { loadTodayContext } from "@/lib/today-server";

/** What was hit on one day, per workout, oldest first. Plan asks for it when a day is opened. */
export async function GET(request: Request) {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isDateParam(date)) return jsonError(400, "invalid_date", "Pick a day.");
  try {
    const ctx = await loadTodayContext(userId);
    if (ctx.hevyError !== null) return mapHevyError(ctx.hevyError);
    const offset = dayOffset(ctx.today, date);
    if (offset > 0 || offset < -7 * (WEEKS_BACK + 1)) return jsonError(400, "invalid_date", "Pick a day.");
    const workouts = workoutsOn(date, ctx.recentWorkouts, ctx.timezone);
    return Response.json({ workouts: await Promise.all(workouts.map((workout) => loadHitsOrSets(userId, ctx, date, workout))) });
  } catch (error) {
    return mapHevyError(error);
  }
}
