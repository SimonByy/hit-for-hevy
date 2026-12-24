import { weekdayName } from "@/lib/dates";
import type { Hits } from "@/lib/hits";
import { compact, formatDay, formatPercent, formatSet, toUnit } from "@/lib/progress-format";
import { isoWeekdayOf } from "@/lib/schedule";
import { bestSet } from "@/lib/stats";
import type { WeightUnit } from "@/lib/units";
import type { WeekRecap } from "@/lib/week";

/** What is on a shared picture. Only training: never sleep, health or a name. */
export type ShareCard = {
  /** For the file name and the text of the picture. */
  name: string;
  kicker: string;
  headline: string;
  stats: { value: string; label: string }[];
  rows: { title: string; value: string; pr: boolean }[];
  /** Rows that don't fit. */
  more: number;
};

const MAX_ROWS = 5;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const count = (value: number, word: string) => ({ value: String(value), label: value === 1 ? word : `${word}s` });

/** A finished workout, PRs first. Null when there is nothing to show. */
export function workoutCard(title: string, date: string, hits: Hits, unit: WeightUnit): ShareCard | null {
  const rows = hits.exercises.flatMap(({ title: name, sets, pr }) => {
    const top = bestSet(sets.map(({ set }) => set));
    return top === null ? [] : [{ title: name, value: formatSet(top, unit), pr }];
  });
  if (rows.length === 0) return null;
  const sorted = [...rows.filter((row) => row.pr), ...rows.filter((row) => !row.pr)];
  const sets = hits.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const name = title.trim() || "Workout";
  return {
    name,
    kicker: `${weekdayName(isoWeekdayOf(date))} ${formatDay(date)}`,
    headline: name,
    stats: [
      ...(hits.prs > 0 ? [count(hits.prs, "PR")] : []),
      ...(hits.hit > 0 ? [{ value: `${hits.hit}/${hits.total}`, label: "Targets hit" }] : []),
      count(sets, "Set"),
      count(rows.length, "Exercise"),
    ].slice(0, 3),
    rows: sorted.slice(0, MAX_ROWS),
    more: Math.max(0, sorted.length - MAX_ROWS),
  };
}

/** A week. `targets` null = not known. */
export function weekCard(week: WeekRecap, targets: { hit: number; total: number } | null, unit: WeightUnit): ShareCard | null {
  if (week.workouts === 0) return null;
  const growth = week.best === null ? [] : [{ title: week.best.title, value: formatPercent(week.best.percent), pr: false }];
  return {
    name: "Week",
    kicker: `${formatDay(week.start)} – ${formatDay(week.end)}`,
    headline: plural(week.workouts, "workout"),
    stats: [
      ...(week.prs.length > 0 ? [count(week.prs.length, "PR")] : []),
      ...(targets !== null && targets.hit > 0 ? [{ value: `${targets.hit}/${targets.total}`, label: "Targets hit" }] : []),
      ...(week.volumeKg > 0 ? [{ value: `${compact(toUnit(week.volumeKg, unit))} ${unit}`, label: "Volume" }] : []),
      count(week.sets, "Set"),
    ].slice(0, 3),
    rows: week.prs.length > 0 ? week.prs.slice(0, MAX_ROWS).map(({ title, set }) => ({ title, value: formatSet(set, unit), pr: true })) : growth,
    more: Math.max(0, week.prs.length - MAX_ROWS),
  };
}
