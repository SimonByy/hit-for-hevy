import { jsonError, mapHevyError, requireUser } from "@/lib/api";
import { localDateString } from "@/lib/dates";
import { isDateParam } from "@/lib/days";
import { loadHitsOrSets } from "@/lib/hits-server";
import { WEEKS_BACK } from "@/lib/plan-days";
import { addDays } from "@/lib/schedule";
import { weekStart } from "@/lib/stats";
import { mapWithLimit } from "@/lib/targets-server";
import { loadTodayContext } from "@/lib/today-server";

/** How many targets were hit in the week from `start` (a Monday): this week or last week. */
export async function GET(request: Request) {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  const start = new URL(request.url).searchParams.get("start") ?? "";
  if (!isDateParam(start)) return jsonError(400, "invalid_date", "Pick a week.");
  try {
    const ctx = await loadTodayContext(userId);
    if (ctx.hevyError !== null) return mapHevyError(ctx.hevyError);
    const monday = weekStart(ctx.today);
    if (weekStart(start) !== start || start > monday || start < addDays(monday, -7 * WEEKS_BACK)) return jsonError(400, "invalid_date", "Pick a week.");
    const end = addDays(start, 6);
    const workouts = ctx.recentWorkouts
      .filter((workout) => !Number.isNaN(Date.parse(workout.start_time)))
      .map((workout) => ({ workout, date: localDateString(new Date(workout.start_time), ctx.timezone) }))
      .filter(({ date }) => date >= start && date <= end);
    const hits = await mapWithLimit(workouts, 2, ({ workout, date }) => loadHitsOrSets(userId, ctx, date, workout));
    const sum = (key: "hit" | "total") => hits.reduce((all, one) => all + one[key], 0);
    return Response.json({ hit: sum("hit"), total: sum("total") });
  } catch (error) {
    return mapHevyError(error);
  }
}
