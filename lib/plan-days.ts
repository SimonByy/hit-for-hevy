import { dayLabel, dayOffset, dayWord, earlierSameRoutine, PREVIEW_DAYS_AHEAD, workoutsOn } from "@/lib/days";
import { formatSet } from "@/lib/progress-format";
import { matchRoutine, planOn, shortMarks, type DayPlan, type Slot } from "@/lib/rotation";
import { addDays, isoWeekdayOf } from "@/lib/schedule";
import type { WeightUnit } from "@/lib/units";
import { compactExercises, type HevyWorkout } from "@/lib/workout-data";

type PlanWorkout = {
  title: string;
  done: boolean;
  /** Logged: every work set. Planned: the number of sets. */
  exercises: { title: string; details: string[] }[];
  /** Planned workouts: where the targets are, or when they will be known. */
  targets: { href: string } | { href: null; after: string } | null;
};

/** One day in the week strip on Plan, ready to show. */
export type PlanDay = {
  date: string;
  /** done = logged in Hevy, none = a past day without a workout. */
  state: "done" | "planned" | "rest" | "none";
  /** The short mark in the strip: "U", "L" or a dash. */
  mark: string;
  /** "Today", "Sun 20 Dec". */
  label: string;
  /** What the strip says to a screen reader. */
  spoken: string;
  workouts: PlanWorkout[];
};

const WEEKS_BACK = 1;
const WEEKS_AHEAD = 2;

/** Last week up to the week after next: what was logged, and what the rotation predicts. */
export function planDays(input: {
  today: string;
  timezone: string;
  unit: WeightUnit;
  slots: readonly Slot[];
  days: ReadonlyMap<string, DayPlan>;
  workouts: readonly (HevyWorkout & { title: string; routine_id?: string | null })[];
  routines: readonly { id: string; exercises: { title: string; sets: number }[] }[];
}): PlanDay[] {
  const { today, timezone, unit, slots, days, workouts, routines } = input;
  const marks = shortMarks(slots.filter((slot) => slot.routineId !== null).map((slot) => slot.title));
  const markOf = (title: string) => marks.get(title.trim()) ?? (title.trim().charAt(0).toUpperCase() || "•");
  const matchesOn = (date: string) =>
    workoutsOn(date, workouts, timezone).flatMap((workout) => matchRoutine(workout, slots) ?? []);
  const doneToday = matchesOn(today).length > 0;
  const monday = addDays(today, 1 - isoWeekdayOf(today));

  const targetsOf = (date: string, routineId: string): PlanWorkout["targets"] => {
    if (date === today) return { href: "/today" };
    const earlier = earlierSameRoutine(today, date, routineId, days, doneToday);
    if (earlier !== null) return { href: null, after: `After ${dayWord(today, earlier.date)}` };
    return dayOffset(today, date) <= PREVIEW_DAYS_AHEAD ? { href: `/today/${date}/targets?from=plan` } : null;
  };

  return Array.from({ length: (WEEKS_BACK + 1 + WEEKS_AHEAD) * 7 }, (_, i): PlanDay => {
    const date = addDays(monday, i - WEEKS_BACK * 7);
    const done = workoutsOn(date, workouts, timezone).map(
      (workout): PlanWorkout => ({
        title: workout.title.trim() || "Workout",
        done: true,
        exercises: compactExercises(workout).map((exercise) => {
          const work = exercise.sets.filter(([kind, , reps]) => kind !== "w" && (reps ?? 0) > 0);
          return { title: exercise.title, details: work.map((set) => formatSet(set, unit)) };
        }),
        targets: null,
      }),
    );
    // A workout outside the rotation, like a run, leaves today's plan standing.
    const plan = date < today || (date === today && doneToday) ? null : planOn(days, date);
    const planned: PlanWorkout | null =
      plan === null || plan.routineId === null || plan.title === null
        ? null
        : {
            title: plan.title.trim(),
            done: false,
            exercises: (routines.find((routine) => routine.id === plan.routineId)?.exercises ?? []).map((exercise) => ({
              title: exercise.title,
              details: [`${exercise.sets} ${exercise.sets === 1 ? "set" : "sets"}`],
            })),
            targets: targetsOf(date, plan.routineId),
          };
    const state = planned !== null ? "planned" : done.length > 0 ? "done" : date < today ? "none" : "rest";
    const main = planned?.title ?? matchesOn(date).at(-1)?.title ?? done.at(-1)?.title;
    return {
      date,
      state,
      mark: main === undefined ? "–" : markOf(main),
      label: dayLabel(today, date),
      spoken: main === undefined ? (state === "rest" ? "rest day" : "no workout") : `${main.trim()}, ${state}`,
      workouts: planned === null ? done : [...done, planned],
    };
  });
}
