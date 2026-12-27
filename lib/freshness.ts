import { localDateString } from "@/lib/dates";
import { dayLabel } from "@/lib/days";
import type { ExerciseInfos, LoggedWorkout } from "@/lib/stats";

/**
 * How fresh each muscle is, from the work sets of the last days. Pure: no clock, no database.
 * The half-life and the limits are our own estimate, all in one place here.
 */
export const HALF_LIFE_HOURS = 16;
/** Above this many points a muscle is not ready. */
export const NOT_READY_ABOVE = 1;
/** Below this many points a muscle is fresh. */
export const FRESH_BELOW = 0.5;
const DIRECT_POINTS = 1;
const ASSISTING_POINTS = 0.5;
const WINDOW_HOURS = 7 * 24;
const HOUR_MS = 3_600_000;

/** Hevy's muscle groups that are on the body, from top to bottom. */
export const BODY_MUSCLES = {
  traps: "Traps",
  shoulders: "Shoulders",
  chest: "Chest",
  upper_back: "Upper back",
  lats: "Lats",
  lower_back: "Lower back",
  abdominals: "Abdominals",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  glutes: "Glutes",
  abductors: "Abductors",
  adductors: "Adductors",
  quadriceps: "Quadriceps",
  hamstrings: "Hamstrings",
  calves: "Calves",
} as const;
export type BodyMuscle = keyof typeof BODY_MUSCLES;
export const BODY_MUSCLE_KEYS = Object.keys(BODY_MUSCLES) as BodyMuscle[];
const isBodyMuscle = (muscle: string): muscle is BodyMuscle => Object.hasOwn(BODY_MUSCLES, muscle);

export type Freshness = "fresh" | "almost" | "not_ready";
export const STATUS_LABEL: Record<Freshness, string> = { fresh: "Fresh", almost: "Almost", not_ready: "Not ready" };
export const STATUS_COLOR: Record<Freshness, string> = { fresh: "var(--fresh)", almost: "var(--almost)", not_ready: "var(--not-ready)" };
export type TimedWorkout = LoggedWorkout & { startedAt: string };
/** One exercise in one workout. `points` is what is left of it now. */
export type Load = { id: string; title: string; date: string; startedAt: string; sets: number; direct: boolean; points: number };
export type MuscleState = {
  points: number;
  status: Freshness;
  /** 0 to 100, not rounded. */
  percent: number;
  hoursUntilFresh: number;
  /** Heaviest first. */
  loads: Load[];
};
export type BodyState = {
  muscles: Record<BodyMuscle, MuscleState>;
  /** Exercises that say nothing about a muscle on the body, newest first. */
  notCounted: Omit<Load, "points" | "direct">[];
};

export function statusOf(points: number): Freshness {
  return points > NOT_READY_ABOVE ? "not_ready" : points >= FRESH_BELOW ? "almost" : "fresh";
}

export const percentFresh = (points: number) => 100 * 0.5 ** points;

export const hoursUntilFresh = (points: number) => (points <= FRESH_BELOW ? 0 : HALF_LIFE_HOURS * Math.log2(points / FRESH_BELOW));

/** "Fresh from tomorrow 08:00". Rounded up to a whole hour: it is an estimate, and never promises too early. */
export function freshFrom(hours: number, now: number, timeZone: string): string {
  if (hours <= 0) return "Fresh now";
  const exact = now + hours * HOUR_MS;
  // Some time zones are half an hour or 45 minutes off: the hour is the one on the user's clock.
  const shift = Number(new Intl.DateTimeFormat("en-GB", { timeZone, minute: "numeric" }).format(new Date(Math.floor(exact / HOUR_MS) * HOUR_MS))) * 60_000;
  const at = new Date(Math.ceil((exact + shift) / HOUR_MS) * HOUR_MS - shift);
  const day = dayLabel(localDateString(new Date(now), timeZone), localDateString(at, timeZone));
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(at);
  return `Fresh from ${day === "Today" || day === "Tomorrow" ? day.toLowerCase() : day} ${time}`;
}

/** What is left of an amount of points after some hours. */
export const pointsAfter = (points: number, hours: number) => points * 0.5 ** (hours / HALF_LIFE_HOURS);

/** The muscles an exercise works, with the points of one set. Null = it cannot be counted. */
function sharesOf(info: ExerciseInfos[string] | undefined): Map<BodyMuscle, number> | null {
  // Hevy's neck and full body are not on the body here; their assisting muscles still count.
  if (info === undefined || info.muscle === "other") return null;
  const shares = new Map<BodyMuscle, number>();
  for (const muscle of info.secondaryMuscles ?? []) if (isBodyMuscle(muscle)) shares.set(muscle, ASSISTING_POINTS);
  if (isBodyMuscle(info.muscle)) shares.set(info.muscle, DIRECT_POINTS);
  return shares.size === 0 ? null : shares;
}

export function bodyState(workouts: readonly TimedWorkout[], infos: ExerciseInfos, now: number): BodyState {
  const loads = new Map<BodyMuscle, Load[]>(BODY_MUSCLE_KEYS.map((muscle) => [muscle, []]));
  const notCounted: BodyState["notCounted"] = [];
  for (const { startedAt, date, exercises } of workouts) {
    const hours = (now - Date.parse(startedAt)) / HOUR_MS;
    if (!(hours >= 0 && hours <= WINDOW_HOURS)) continue;
    // The same exercise twice in a workout is one line.
    const sets = new Map<string, { title: string; count: number }>();
    for (const exercise of exercises) {
      const count = exercise.sets.filter(([kind]) => kind !== "w").length + (sets.get(exercise.id)?.count ?? 0);
      if (count > 0) sets.set(exercise.id, { title: exercise.title, count });
    }
    for (const [id, { title, count }] of sets) {
      if (infos[id]?.muscle === "cardio") continue;
      const line = { id, title, date, startedAt, sets: count };
      const shares = sharesOf(infos[id]);
      if (shares === null) notCounted.push(line);
      shares?.forEach((share, muscle) =>
        loads.get(muscle)?.push({ ...line, direct: share === DIRECT_POINTS, points: pointsAfter(count * share, hours) }),
      );
    }
  }
  const muscles = Object.fromEntries(
    [...loads].map(([muscle, list]) => {
      const points = list.reduce((sum, load) => sum + load.points, 0);
      list.sort((a, b) => b.points - a.points);
      return [muscle, { points, status: statusOf(points), percent: percentFresh(points), hoursUntilFresh: hoursUntilFresh(points), loads: list }];
    }),
  ) as Record<BodyMuscle, MuscleState>;
  return { muscles, notCounted: notCounted.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)) };
}
