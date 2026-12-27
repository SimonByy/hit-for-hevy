import { addDays, isoWeekdayOf } from "@/lib/schedule";

/** Pure calculations behind Progress and Goals. Weights are in kg, dates are local YYYY-MM-DD. */

/** w = warm-up, n = normal, f = failure, d = drop set. Then kg and reps. */
export type LoggedSet = readonly ["w" | "n" | "f" | "d", number | null, number | null];
export type LoggedExercise = { id: string; title: string; sets: LoggedSet[] };
export type LoggedWorkout = { date: string; title: string; exercises: LoggedExercise[] };
export type ExerciseInfo = {
  title: string;
  type: string;
  muscle: string;
  /** Hevy's assisting muscles. Null or absent = not read from Hevy yet. */
  secondaryMuscles?: readonly string[] | null;
};
export type ExerciseInfos = Record<string, ExerciseInfo>;

export const MUSCLES = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Core", "Other"] as const;
export type Muscle = (typeof MUSCLES)[number];

const MUSCLE_OF: Record<string, Muscle> = {
  chest: "Chest",
  lats: "Back",
  upper_back: "Back",
  lower_back: "Back",
  traps: "Back",
  shoulders: "Shoulders",
  biceps: "Arms",
  triceps: "Arms",
  forearms: "Arms",
  quadriceps: "Legs",
  hamstrings: "Legs",
  glutes: "Legs",
  calves: "Legs",
  abductors: "Legs",
  adductors: "Legs",
  abdominals: "Core",
};

/** Hevy's muscle group of an exercise, in the six groups of the filter. Anything else is Other. */
export function muscleOf(hevyMuscle: string): Muscle {
  return MUSCLE_OF[hevyMuscle] ?? "Other";
}

/** The color of each group, set in globals.css for light and dark. */
export const MUSCLE_COLOR: Record<Muscle, string> = {
  Chest: "var(--m-chest)",
  Back: "var(--m-back)",
  Shoulders: "var(--m-shoulders)",
  Arms: "var(--m-arms)",
  Legs: "var(--m-legs)",
  Core: "var(--m-core)",
  Other: "var(--m-other)",
};

/** Strength is growth in %: the first choice everywhere. The estimated one-rep max itself comes last. */
export const METRICS = ["strength", "heaviest", "volume", "reps", "e1rm"] as const;
export type Metric = (typeof METRICS)[number];

export const PERIODS = ["1W", "4W", "3M", "6M", "1Y", "All"] as const;
export type Period = (typeof PERIODS)[number];
const PERIOD_DAYS: Record<Period, number | null> = { "1W": 7, "4W": 28, "3M": 91, "6M": 182, "1Y": 365, All: null };

/** First day of the period that ends today, or null for All. */
export function periodStart(period: Period, today: string): string | null {
  const days = PERIOD_DAYS[period];
  return days === null ? null : addDays(today, -(days - 1));
}

export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekdayOf(date));
}

/** Highest rep count the one-rep-max estimate is used for; above it the formula drifts too far. */
export const E1RM_MAX_REPS = 12;

/** Epley estimate of a one-rep max. Null when the set cannot say anything about it. */
export function estimate1RM(kg: number | null, reps: number | null): number | null {
  if (kg === null || reps === null || kg <= 0 || reps < 1 || reps > E1RM_MAX_REPS) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

const isWork = (set: LoggedSet) => set[0] !== "w";
/** Assisted weight helps the lifter, so it is never counted as lifted weight. */
const countsWeight = (type: string) => !type.includes("assisted");
/** Added weight on a pull-up is not the whole load, so a one-rep max only fits plain weight and reps. */
export const hasOneRepMax = (type: string) => type === "weight_reps";

/** The metrics that say something for an exercise of this type. */
export function metricsFor(type: string, sets: readonly LoggedSet[]): Metric[] {
  const work = sets.filter(isWork);
  const reps = work.some((set) => (set[2] ?? 0) > 0);
  const weight = countsWeight(type) && work.some((set) => (set[1] ?? 0) > 0 && (set[2] ?? 0) > 0);
  const oneRep = hasOneRepMax(type) && work.some((set) => estimate1RM(set[1], set[2]) !== null);
  return METRICS.filter((m) => (m === "e1rm" ? oneRep : m === "strength" || m === "reps" ? reps : weight));
}

/** One number for the sets of one exercise on one day. Warm-ups never count. Null = nothing to show. */
export function metricValue(metric: Exclude<Metric, "strength">, type: string, sets: readonly LoggedSet[]): number | null {
  const work = sets.filter(isWork);
  if (metric === "reps") {
    const total = work.reduce((sum, set) => sum + (set[2] ?? 0), 0);
    return total > 0 ? total : null;
  }
  if (!countsWeight(type)) return null;
  if (metric === "volume") {
    const total = work.reduce((sum, set) => sum + (set[1] ?? 0) * (set[2] ?? 0), 0);
    return total > 0 ? total : null;
  }
  const values = work
    .map((set) => (metric === "e1rm" ? (hasOneRepMax(type) ? estimate1RM(set[1], set[2]) : null) : (set[2] ?? 0) > 0 ? set[1] : null))
    .filter((value): value is number => value !== null && value > 0);
  return values.length === 0 ? null : Math.max(...values);
}

/** The set that says most: the highest est. 1RM, else the heaviest, else the most reps. Warm-ups never count. */
export function bestSet(sets: readonly LoggedSet[]): LoggedSet | null {
  const work = sets.filter((set) => isWork(set) && (set[2] ?? 0) > 0);
  const rank = (set: LoggedSet) => [estimate1RM(set[1], set[2]) ?? 0, set[1] ?? 0, set[2] ?? 0];
  return work.reduce<LoggedSet | null>((best, set) => {
    if (best === null) return set;
    const a = rank(set);
    const b = rank(best);
    const at = a.findIndex((value, i) => value !== b[i]);
    return at >= 0 && (a[at] as number) > (b[at] as number) ? set : best;
  }, null);
}

export type ExercisePoint = { date: string; value: number; pr: boolean; sets: LoggedSet[] };

/**
 * One point per training day. A PR is a new all-time best in est. 1RM or heaviest set (also against
 * workouts before the period); the first time ever is not a PR. Volume and reps have no PRs.
 */
export function exerciseSeries(
  workouts: readonly LoggedWorkout[],
  id: string,
  type: string,
  metric: Exclude<Metric, "strength">,
  from: string | null,
): ExercisePoint[] {
  const byDate = new Map<string, LoggedSet[]>();
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (exercise.id !== id) continue;
      byDate.set(workout.date, [...(byDate.get(workout.date) ?? []), ...exercise.sets]);
    }
  }
  const points: ExercisePoint[] = [];
  let best: number | null = null;
  for (const date of [...byDate.keys()].sort()) {
    const sets = byDate.get(date) ?? [];
    const value = metricValue(metric, type, sets);
    if (value === null) continue;
    const pr = (metric === "e1rm" || metric === "heaviest") && best !== null && value > best + 1e-9;
    if (best === null || value > best) best = value;
    points.push({ date, value, pr, sets: sets.filter(isWork) });
  }
  return from === null ? points : points.filter((point) => point.date >= from);
}

/** Whether these sets hold a PR against everything before them: the same rule as exerciseSeries. */
export function isRecord(type: string, sets: readonly LoggedSet[], earlier: readonly LoggedSet[]): boolean {
  return (["e1rm", "heaviest"] as const).some((metric) => {
    const before = metricValue(metric, type, earlier);
    const now = metricValue(metric, type, sets);
    return before !== null && now !== null && now > before + 1e-9;
  });
}

export type ExerciseCount = { id: string; title: string; muscle: Muscle; sessions: number };

/** Every logged exercise with the number of days it was trained, most trained first. */
export function exerciseCounts(workouts: readonly LoggedWorkout[], infos: ExerciseInfos): ExerciseCount[] {
  const days = new Map<string, Set<string>>();
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (!exercise.sets.some(isWork)) continue;
      const set = days.get(exercise.id) ?? new Set<string>();
      set.add(workout.date);
      days.set(exercise.id, set);
    }
  }
  return [...days.entries()]
    .map(([id, set]) => ({
      id,
      title: infos[id]?.title ?? "Exercise",
      muscle: muscleOf(infos[id]?.muscle ?? "other"),
      sessions: set.size,
    }))
    .sort((a, b) => b.sessions - a.sessions || a.title.localeCompare(b.title));
}

export type WeekPoint = {
  date: string;
  value: number;
  /** Mean of this and the 3 weeks before it. Null in the first weeks and the running week. */
  trend: number | null;
  /** The running week: shown, but left out of trend and comparison. */
  partial: boolean;
};

const TREND_WEEKS = 4;

/** Volume or reps per week (Monday first), for some muscle groups or for everything. Empty weeks count as 0. */
export function weeklySeries(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  muscles: readonly Muscle[],
  metric: "volume" | "reps",
  from: string | null,
  today: string,
): WeekPoint[] {
  const weeks = new Map<string, { value: number }>();
  for (const workout of workouts) {
    if (workout.date > today) continue;
    for (const exercise of workout.exercises) {
      const info = infos[exercise.id];
      if (muscles.length > 0 && !muscles.includes(muscleOf(info?.muscle ?? "other"))) continue;
      const value = metricValue(metric, info?.type ?? "weight_reps", exercise.sets);
      if (value === null) continue;
      const key = weekStart(workout.date);
      const week = weeks.get(key) ?? { value: 0 };
      week.value += value;
      weeks.set(key, week);
    }
  }
  if (weeks.size === 0) return [];
  const first = [...weeks.keys()].sort()[0] as string;
  const current = weekStart(today);
  const start = from === null || weekStart(from) < first ? first : weekStart(from);
  const points: WeekPoint[] = [];
  const history: number[] = [];
  for (let date = first; date <= current; date = addDays(date, 7)) {
    const week = weeks.get(date);
    const partial = date === current;
    const value = week?.value ?? 0;
    if (!partial) history.push(value);
    if (date < start) continue;
    const last = history.slice(-TREND_WEEKS);
    points.push({
      date,
      value,
      trend: partial || last.length < TREND_WEEKS ? null : last.reduce((a, b) => a + b, 0) / TREND_WEEKS,
      partial,
    });
  }
  return points.some((point) => point.value > 0) ? points : [];
}

/** Average of the first and the last (up to 4) complete weeks, so one good or bad week doesn't decide it. */
export function compareWeeks(points: readonly WeekPoint[]): { from: number; to: number } | null {
  const full = points.filter((point) => !point.partial).map((point) => point.value);
  const size = Math.min(TREND_WEEKS, Math.floor(full.length / 2));
  if (size < 1) return null;
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  return { from: mean(full.slice(0, size)), to: mean(full.slice(-size)) };
}

export type StrengthPoint = { date: string; value: number };

export const MAIN_LIFTS = 6;
/** A lift not trained for longer than this stops counting, and starts fresh when it returns. */
const LIFT_STALE_DAYS = 42;

/**
 * Strength in % since the start of the period, for everything or for some muscle groups. Per week, the average change in est. 1RM of the
 * main lifts (the 6 most trained ones in the period). Adding up kilos would jump whenever a lift starts or
 * stops; averaging each lift's own change does not.
 */
export function overallStrength(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  from: string | null,
  muscles: readonly Muscle[] = [],
  daily = false,
): { points: StrengthPoint[]; lifts: string[] } {
  if (daily && from !== null) return strengthOfWeek(workouts, infos, from, muscles);
  const series = exerciseCounts(
    workouts.filter((workout) => from === null || workout.date >= from),
    infos,
  )
    .filter((exercise) => muscles.length === 0 || muscles.includes(exercise.muscle))
    .filter((exercise) => hasOneRepMax(infos[exercise.id]?.type ?? ""))
    .map((exercise) => ({
      ...exercise,
      points: exerciseSeries(workouts, exercise.id, "weight_reps", "e1rm", from),
    }))
    .filter((exercise) => exercise.points.length >= 2)
    .slice(0, MAIN_LIFTS);
  if (series.length === 0) return { points: [], lifts: [] };

  const best = series.map((exercise) => {
    const weeks = new Map<string, number>();
    for (const point of exercise.points) {
      const week = weekStart(point.date);
      weeks.set(week, Math.max(weeks.get(week) ?? 0, point.value));
    }
    return weeks;
  });
  const weeks = [...new Set(best.flatMap((b) => [...b.keys()]))].sort();
  const last = series.map(() => null as { week: string; kg: number } | null);
  const points: StrengthPoint[] = [];
  let log = 0;
  for (const week of weeks) {
    let sum = 0;
    let active = 0;
    series.forEach((_, i) => {
      const previous = last[i] ?? null;
      const counts = previous !== null && addDays(previous.week, LIFT_STALE_DAYS) >= week;
      if (counts) active += 1;
      const kg = best[i]?.get(week);
      if (kg === undefined) return;
      if (counts && previous !== null) sum += Math.log(kg / previous.kg);
      last[i] = { week, kg };
    });
    if (active > 0) log += sum / active;
    points.push({ date: week, value: (Math.exp(log) - 1) * 100 });
  }
  return {
    points,
    lifts: series.map((exercise) => exercise.id),
  };
}

/** What a lift is compared by: est. 1RM, else the heaviest set, else the most reps in a set. */
export type LiftMeasure = "e1rm" | "weight" | "reps";

/** The most trained exercises of the period, for some muscle groups or for everything. */
export function mainLifts(workouts: readonly LoggedWorkout[], infos: ExerciseInfos, muscles: readonly Muscle[], from: string | null, daily = false): string[] {
  const inside = new Set(workouts.filter((workout) => from === null || workout.date >= from).flatMap((workout) => workout.exercises.map((e) => e.id)));
  const ranked = daily && from !== null ? addDays(from, -RANK_DAYS) : from;
  return exerciseCounts(
    workouts.filter((workout) => ranked === null || workout.date >= ranked),
    infos,
  )
    .filter((exercise) => inside.has(exercise.id))
    .filter((exercise) => muscles.length === 0 || muscles.includes(exercise.muscle))
    .slice(0, MAIN_LIFTS)
    .map((exercise) => exercise.id);
}

type LiftSets = { date: string; sets: LoggedSet[] }[];

/** The work sets of an exercise per day. Two workouts on one day count as one. */
function setsOf(workouts: readonly LoggedWorkout[], id: string): LiftSets {
  const days = new Map<string, LoggedSet[]>();
  for (const workout of workouts) {
    const sets = workout.exercises.filter((e) => e.id === id).flatMap((e) => e.sets).filter((set) => isWork(set) && (set[2] ?? 0) > 0);
    if (sets.length > 0) days.set(workout.date, [...(days.get(workout.date) ?? []), ...sets]);
  }
  return [...days.entries()]
    .map(([date, sets]) => ({ date, sets }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function measureOf(type: string, days: LiftSets): LiftMeasure {
  const metrics = metricsFor(type, days.flatMap((day) => day.sets));
  return metrics.includes("e1rm") ? "e1rm" : metrics.includes("heaviest") ? "weight" : "reps";
}

function scoreOf(measure: LiftMeasure, type: string, sets: readonly LoggedSet[]): number | null {
  if (measure !== "reps") return metricValue(measure === "e1rm" ? "e1rm" : "heaviest", type, sets);
  const most = Math.max(0, ...sets.map((set) => set[2] ?? 0));
  return most > 0 ? most : null;
}

/** The heaviest work set of the last day an exercise was trained with weight. */
export function lastUsed(workouts: readonly LoggedWorkout[], id: string): { date: string; set: LoggedSet } | null {
  const day = setsOf(workouts, id).findLast(({ sets }) => sets.some((set) => (set[1] ?? 0) > 0));
  if (!day) return null;
  const set = day.sets.reduce((best, next) => ((next[1] ?? 0) > (best[1] ?? 0) ? next : best));
  return { date: day.date, set };
}

/** A lift in one week (or on one day), with the set behind its score. */
export type LiftPoint = { date: string; score: number; set: LoggedSet };

/**
 * The score of a lift per week of the period: its best set of that week. With `daily` (a period of one week)
 * the first point is the week before, or the last time, and then the best so far on each training day.
 */
export function liftPoints(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  id: string,
  from: string | null,
  daily = false,
): LiftPoint[] {
  const type = infos[id]?.type ?? "weight_reps";
  const all = setsOf(workouts, id);
  const measure = measureOf(type, all);
  const days = all.flatMap(({ date, sets }): LiftPoint[] => {
    const score = scoreOf(measure, type, sets);
    const set =
      measure === "e1rm"
        ? bestSet(sets)
        : sets.reduce((best, next) => ((next[measure === "reps" ? 2 : 1] ?? 0) > (best[measure === "reps" ? 2 : 1] ?? 0) ? next : best));
    return score === null || set === null ? [] : [{ date, score, set }];
  });
  const best = (points: readonly LiftPoint[]) => points.reduce<LiftPoint | null>((top, point) => (top === null || point.score > top.score ? point : top), null);

  if (daily && from !== null) {
    const inside = days.filter((day) => day.date >= from);
    if (inside.length === 0) return [];
    const earlier = days.filter((day) => day.date < from);
    const start = best(earlier.filter((day) => day.date >= addDays(from, -7))) ?? earlier.filter((day) => day.date >= addDays(from, -LIFT_STALE_DAYS)).at(-1);
    const soFar = inside.map((day, i) => ({ ...(best(inside.slice(0, i + 1)) as LiftPoint), date: day.date }));
    // Without anything before it there is no growth to show, only the best set.
    return start ? [start, ...soFar] : soFar.slice(-1);
  }
  const weeks = new Map<string, LiftPoint>();
  for (const day of days) {
    if (from !== null && day.date < from) continue;
    const week = weekStart(day.date);
    const known = weeks.get(week);
    if (!known || day.score > known.score) weeks.set(week, { ...day, date: week });
  }
  return [...weeks.values()];
}

/** Each lift with its best score of every week it was trained in the period, oldest first: what strength is based on too. */
export function liftPeriods(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  ids: readonly string[],
  from: string | null,
  daily = false,
): { id: string; title: string; points: LiftPoint[] }[] {
  return ids.flatMap((id) => {
    const points = liftPoints(workouts, infos, id, from, daily);
    return points.length === 0 ? [] : [{ id, title: infos[id]?.title ?? "Exercise", points }];
  });
}

/** Days before the last seven that the average lift is ranked on: one week says too little about what is trained most. */
const RANK_DAYS = 84;

/**
 * Strength over one week, per training day: the average growth of the main lifts against the week before
 * (or the last time, when a lift was not trained then). Starts at 0 on the day before the period.
 */
function strengthOfWeek(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  from: string,
  muscles: readonly Muscle[],
): { points: StrengthPoint[]; lifts: string[] } {
  const lifts = exerciseCounts(
    workouts.filter((workout) => workout.date >= addDays(from, -RANK_DAYS)),
    infos,
  )
    .filter((exercise) => muscles.length === 0 || muscles.includes(exercise.muscle))
    .filter((exercise) => hasOneRepMax(infos[exercise.id]?.type ?? ""))
    .map((exercise) => ({ id: exercise.id, points: liftPoints(workouts, infos, exercise.id, from, true) }))
    .filter(({ points }) => points.length >= 2 && (points[0] as LiftPoint).date < from)
    .slice(0, MAIN_LIFTS);
  if (lifts.length === 0) return { points: [], lifts: [] };
  const dates = [...new Set(lifts.flatMap(({ points }) => points.slice(1).map((point) => point.date)))].sort();
  return {
    lifts: lifts.map(({ id }) => id),
    points: [
      { date: addDays(from, -1), value: 0 },
      ...dates.map((date) => {
        const sum = lifts.reduce((total, { points }) => {
          const now = points.findLast((point) => point.date <= date) as LiftPoint;
          return total + Math.log(now.score / (points[0] as LiftPoint).score);
        }, 0);
        return { date, value: (Math.exp(sum / lifts.length) - 1) * 100 };
      }),
    ],
  };
}

/** Volume or reps on each of the last seven days, and the total of the seven days before. */
export function dailySeries(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  muscles: readonly Muscle[],
  metric: "volume" | "reps",
  today: string,
): { points: { date: string; value: number }[]; before: number } {
  const totals = new Map<string, number>();
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      const info = infos[exercise.id];
      if (muscles.length > 0 && !muscles.includes(muscleOf(info?.muscle ?? "other"))) continue;
      const value = metricValue(metric, info?.type ?? "weight_reps", exercise.sets);
      if (value !== null) totals.set(workout.date, (totals.get(workout.date) ?? 0) + value);
    }
  }
  const on = (back: number) => ({ date: addDays(today, -back), value: totals.get(addDays(today, -back)) ?? 0 });
  return {
    points: [6, 5, 4, 3, 2, 1, 0].map(on),
    before: [7, 8, 9, 10, 11, 12, 13].reduce((sum, back) => sum + on(back).value, 0),
  };
}

/** Workouts, PRs in est. 1RM and the average volume of a complete week, for everything or some muscle groups. */
export function periodTotals(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  muscles: readonly Muscle[],
  from: string | null,
  today: string,
): { workouts: number; prs: number; weeklyVolume: number } {
  const counts = (id: string) => muscles.length === 0 || muscles.includes(muscleOf(infos[id]?.muscle ?? "other"));
  const period = workouts.filter((workout) => (from === null || workout.date >= from) && workout.date <= today);
  const done = period.filter((workout) => workout.exercises.some((e) => counts(e.id) && e.sets.some(isWork)));
  const trained = new Set(period.flatMap((workout) => workout.exercises.map((e) => e.id)).filter(counts));
  let prs = 0;
  for (const id of trained) {
    prs += exerciseSeries(workouts, id, infos[id]?.type ?? "weight_reps", "e1rm", from).filter((point) => point.pr).length;
  }
  const weeks = weeklySeries(workouts, infos, muscles, "volume", from, today);
  const full = weeks.filter((week) => !week.partial);
  const used = full.length > 0 ? full : weeks;
  return { workouts: done.length, prs, weeklyVolume: used.reduce((sum, week) => sum + week.value, 0) / Math.max(1, used.length) };
}

/** Each lift trained in the week of `monday`: its best set, and the change in % against the week before. */
export function liftWeeks(
  workouts: readonly LoggedWorkout[],
  infos: ExerciseInfos,
  ids: readonly string[],
  monday: string,
): { id: string; title: string; measure: LiftMeasure; best: LoggedSet; change: number | null }[] {
  return ids.flatMap((id) => {
    const type = infos[id]?.type ?? "weight_reps";
    const all = setsOf(workouts, id);
    const measure = measureOf(type, all);
    const inWeek = (start: string) => all.filter((day) => weekStart(day.date) === start).flatMap((day) => day.sets);
    const sets = inWeek(monday);
    const best = measure === "reps" ? [...sets].sort((a, b) => (b[2] ?? 0) - (a[2] ?? 0))[0] : bestSet(sets);
    if (!best) return [];
    const now = scoreOf(measure, type, sets);
    const before = scoreOf(measure, type, inWeek(addDays(monday, -7)));
    return [{ id, title: infos[id]?.title ?? "Exercise", measure, best, change: now === null || before === null ? null : (now / before - 1) * 100 }];
  });
}

export type Weighing = readonly [date: string, kg: number];
export type BodyweightPoint = { date: string; value: number; average: number };

/** Weigh-ins with the average of the 7 days up to and including each one. */
export function bodyweightSeries(weighings: readonly Weighing[], from: string | null): BodyweightPoint[] {
  const sorted = [...weighings].sort((a, b) => a[0].localeCompare(b[0]));
  return sorted
    .map(([date, value]) => {
      const since = addDays(date, -6);
      const window = sorted.filter(([d]) => d >= since && d <= date).map(([, kg]) => kg);
      return { date, value, average: window.reduce((a, b) => a + b, 0) / window.length };
    })
    .filter((point) => from === null || point.date >= from);
}

/** Best est. 1RM ever logged for an exercise: the "current" value of a strength goal. */
export function bestOneRepMax(workouts: readonly LoggedWorkout[], id: string): number | null {
  let best: number | null = null;
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (exercise.id !== id) continue;
      const value = metricValue("e1rm", "weight_reps", exercise.sets);
      if (value !== null && (best === null || value > best)) best = value;
    }
  }
  return best;
}

/** Share of the way from start to target, 0 to 1. Works in both directions (gaining and losing weight). */
export function goalProgress(start: number, target: number, current: number): number {
  if (start === target) return 1;
  return Math.min(1, Math.max(0, (current - start) / (target - start)));
}
