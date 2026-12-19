import { addDays } from "@/lib/schedule";
import { bodyweightSeries, liftPoints, weekStart } from "@/lib/stats";
import type { GoalRow, ProgressData } from "@/lib/workouts-server";

/** The pace comes from this many days: recent enough to be true now, long enough to smooth out one good week. */
const WINDOW_DAYS = 84;
/** Without anything this recent there is no pace. */
const FRESH_DAYS = 28;
/** Further away than this is a guess, not an estimate. */
const MAX_DAYS = 730;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Point = { date: string; value: number };
const dayOf = (date: string) => Date.parse(date) / 86_400_000;

/** Days until `target` when things go on like they did, by the straight line that fits the points best. Null = can't say. */
export function daysToTarget(points: readonly Point[], current: number, target: number, today: string, min: { points: number; days: number }): number | null {
  const recent = points.filter((point) => point.date >= addDays(today, -WINDOW_DAYS) && point.date <= today);
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last || recent.length < min.points) return null;
  if (dayOf(last.date) - dayOf(first.date) < min.days || last.date < addDays(today, -FRESH_DAYS)) return null;
  const xs = recent.map((point) => dayOf(point.date));
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = recent.reduce((sum, point) => sum + point.value, 0) / recent.length;
  const spread = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  const perDay = recent.reduce((sum, point, i) => sum + ((xs[i] as number) - meanX) * (point.value - meanY), 0) / spread;
  const days = (target - current) / perDay;
  return Number.isFinite(days) && days > 0 && days <= MAX_DAYS ? Math.ceil(days) : null;
}

/** "in about 5 weeks", or "around March 2027" when it is further away. */
export function paceText(days: number, today: string): string {
  if (days <= 56) {
    const weeks = Math.max(1, Math.round(days / 7));
    return `in about ${weeks} ${weeks === 1 ? "week" : "weeks"}`;
  }
  const date = addDays(today, days);
  return `around ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
}

/** When this goal is reached at the pace of the last 12 weeks, or null when there is no clear pace towards it. */
export function goalPace(goal: Pick<GoalRow, "kind" | "templateId" | "targetKg">, current: number | null, data: ProgressData): string | null {
  if (current === null) return null;
  const { today } = data;
  const from = addDays(today, -WINDOW_DAYS);
  const days =
    goal.kind === "bodyweight"
      ? daysToTarget(
          bodyweightSeries(data.bodyweight, from).map((point) => ({ date: point.date, value: point.average })),
          current,
          goal.targetKg,
          today,
          { points: 3, days: 14 },
        )
      : daysToTarget(
          // The running week can still get better, so it doesn't count yet.
          liftPoints(data.workouts, data.exercises, goal.templateId ?? "", from)
            .filter((point) => point.date < weekStart(today))
            .map((point) => ({ date: point.date, value: point.score })),
          current,
          goal.targetKg,
          today,
          { points: 4, days: 21 },
        );
  return days === null ? null : paceText(days, today);
}
