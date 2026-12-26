import { localDateString } from "@/lib/dates";
import type { HevyWorkout } from "@/lib/workout-data";
import type { ExerciseKind, PlanSet, RepRange, Session, SetType } from "@/lib/progression";

/** Shapes of the Hevy routine and history responses that we use. */
export type HevyRepRange = { start: number | null; end: number | null };

export type HevySet = {
  index: number;
  type: SetType;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  custom_metric: number | null;
  rep_range?: HevyRepRange | null;
};

export type HevyPinnedNote = { id?: string; content: string; created_at?: string };

export type HevyExercise = {
  index: number;
  title: string;
  exercise_template_id: string;
  superset_id: number | null;
  rest_seconds: number | null;
  /** Deprecated per-exercise notes. Never sent back. */
  notes?: string | null;
  pinned_notes: HevyPinnedNote[];
  sets: HevySet[];
};

export type HevyRoutine = {
  id: string;
  title: string;
  folder_id: number | null;
  notes: string | null;
  exercises: HevyExercise[];
};

/** One logged set from GET /v1/exercise_history/{templateId}. Newest workout first. */
export type HevyHistoryEntry = {
  workout_id: string;
  workout_start_time: string;
  set_type: SetType;
  weight_kg: number | null;
  reps: number | null;
};

/** The set as sent back in a PUT. rep_range is only present when it has a value. */
export type HevyPutSet = {
  type: SetType;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  custom_metric: number | null;
  rep_range?: HevyRepRange;
};

export type HevyPutBody = {
  routine: {
    title: string;
    folder_id: number | null;
    notes: string;
    exercises: {
      exercise_template_id: string;
      superset_id: number | null;
      rest_seconds: number | null;
      pinned_notes: { content: string }[];
      sets: HevyPutSet[];
    }[];
  };
};

/** Everything about a routine that a PUT must keep, without ids, timestamps or notes. */
export type RoutineShape = {
  title: string;
  folder_id: number | null;
  notes: string;
  exercises: {
    exercise_template_id: string;
    superset_id: number | null;
    rest_seconds: number | null;
    sets: {
      type: SetType;
      weight_kg: number | null;
      reps: number | null;
      distance_meters: number | null;
      duration_seconds: number | null;
      custom_metric: number | null;
      rep_range: HevyRepRange | null;
    }[];
  }[];
};

/** Pull-ups, dips and the like: your own weight, with extra weight or without. Hevy's API uses the first name. */
const BODYWEIGHT_TYPES: ReadonlySet<string> = new Set(["bodyweight_weighted", "bodyweight_reps"]);

/**
 * The history as the rules need it. On a bodyweight exercise 0 kg and no weight both mean "only yourself": 0 kg
 * once extra weight was ever used (so there is something to add to), no weight otherwise.
 */
export function readHistory(type: string, entries: readonly HevyHistoryEntry[]): { kind: ExerciseKind; entries: HevyHistoryEntry[] } {
  if (!BODYWEIGHT_TYPES.has(type)) return { kind: kindFromTemplateType(type, false), entries: [...entries] };
  const extra = entries.some((entry) => (entry.weight_kg ?? 0) > 0);
  return {
    kind: kindFromTemplateType(type, extra),
    entries: entries.map((entry) => ({ ...entry, weight_kg: extra ? (entry.weight_kg ?? 0) : null })),
  };
}

/** Sets per type of the same exercise higher up in the routine, for an exercise that is in it more than once. */
function setsBefore(routine: HevyRoutine, ex: HevyExercise): Partial<Record<SetType, number>> {
  const counts: Partial<Record<SetType, number>> = {};
  for (const other of routine.exercises) {
    if (other === ex) break;
    if (other.exercise_template_id !== ex.exercise_template_id) continue;
    for (const set of other.sets) counts[set.type] = (counts[set.type] ?? 0) + 1;
  }
  return counts;
}

/**
 * The sessions with only the sets of this place in the routine, for an exercise that is in it more than once: Hevy's
 * history has all its sets in one row. The logged workout says where each part ends. Without it, or when it doesn't
 * fit, the planned sets higher up are counted.
 */
export function sessionsAtPlace(sessions: Session[], routine: HevyRoutine, ex: HevyExercise, workouts: readonly HevyWorkout[]): Session[] {
  const same = routine.exercises.filter((other) => other.exercise_template_id === ex.exercise_template_id);
  if (same.length < 2) return sessions;
  const place = same.indexOf(ex);
  const before = setsBefore(routine, ex);
  return sessions.map((session) => {
    const parts = (workouts.find((workout) => workout.id === session.workoutId)?.exercises ?? [])
      .filter((other) => other.exercise_template_id === ex.exercise_template_id)
      .map((other) => other.sets?.length ?? 0);
    const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0);
    if (parts.length > 1 && sum(parts) === session.sets.length) {
      const start = sum(parts.slice(0, place));
      return { ...session, sets: session.sets.slice(start, start + (parts[place] ?? 0)) };
    }
    const skip = { ...before };
    const sets = session.sets.filter(({ type }) => {
      const left = skip[type] ?? 0;
      skip[type] = left - 1;
      return left <= 0;
    });
    return { ...session, sets };
  });
}

/** Kind of exercise from the Hevy template type. "skip" gets no targets. */
export function kindFromTemplateType(type: string, historyHasWeight: boolean): ExerciseKind {
  if (BODYWEIGHT_TYPES.has(type)) return historyHasWeight ? "weight" : "reps";
  switch (type) {
    case "weight_reps":
      return "weight";
    case "reps_only":
      return "reps";
    default:
      return "skip";
  }
}

/** Rep range of a set, or null when absent or empty. */
function repRangeOf(set: HevySet): HevyRepRange | null {
  const range = set.rep_range;
  if (!range) {
    return null;
  }
  const start = range.start ?? null;
  const end = range.end ?? null;
  return start === null && end === null ? null : { start, end };
}

/** The rep range of an exercise in the routine: the one of its first work set that has a whole range. */
export function rangeOfSets(sets: readonly Pick<HevySet, "type" | "rep_range">[]): RepRange | null {
  for (const { type, rep_range: range } of sets) {
    if ((type === "normal" || type === "failure") && range?.start != null && range.end != null) return { min: range.start, max: range.end };
  }
  return null;
}

/** Whether a rep range changes anything: not for timed, distance, assisted or reps-only exercises. Without a known type the sets decide. */
export function takesRepRange(type: string | undefined, sets: readonly Pick<HevySet, "distance_meters" | "duration_seconds">[]): boolean {
  if (type !== undefined) return kindFromTemplateType(type, true) === "weight";
  return !sets.some((set) => set.duration_seconds != null || set.distance_meters != null);
}

/** The plan for the progression rules: one entry per set, in routine order. */
export function planFromExercise(ex: HevyExercise): PlanSet[] {
  return ex.sets.map((set) => ({ type: set.type, repRange: repRangeOf(set) }));
}

/**
 * Groups history entries into sessions (one per workout), keeping the order of first appearance.
 * A session is a bad night when its local date (in timeZone) is in badNightDates.
 */
export function sessionsFromHistory(
  entries: readonly HevyHistoryEntry[],
  badNightDates: ReadonlySet<string> = new Set<string>(),
  timeZone = "UTC",
  /** Days on which Ease back in counted. */
  easedDates: ReadonlySet<string> = new Set<string>(),
): Session[] {
  const byWorkout = new Map<string, Session>();
  for (const entry of entries) {
    let session = byWorkout.get(entry.workout_id);
    if (!session) {
      const started = new Date(entry.workout_start_time);
      const day = Number.isNaN(started.getTime()) ? "" : localDateString(started, timeZone);
      session = { workoutId: entry.workout_id, startTime: entry.workout_start_time, sets: [], badNight: badNightDates.has(day), eased: easedDates.has(day) };
      byWorkout.set(entry.workout_id, session);
    }
    session.sets.push({ type: entry.set_type, weightKg: entry.weight_kg, reps: entry.reps });
  }
  return [...byWorkout.values()];
}

/** The pinned note contents per exercise, in routine order. */
export function notesOf(routine: HevyRoutine): string[][] {
  return routine.exercises.map((ex) => ex.pinned_notes.map((note) => note.content));
}

/** Everything a PUT has to keep. Ids, timestamps, exercise notes and set indexes are left out. */
export function routineShape(routine: HevyRoutine): RoutineShape {
  return {
    title: routine.title,
    folder_id: routine.folder_id,
    notes: routine.notes ?? "",
    exercises: routine.exercises.map((ex) => ({
      exercise_template_id: ex.exercise_template_id,
      superset_id: ex.superset_id ?? null,
      rest_seconds: ex.rest_seconds ?? null,
      sets: ex.sets.map((set) => ({
        type: set.type,
        weight_kg: set.weight_kg ?? null,
        reps: set.reps ?? null,
        distance_meters: set.distance_meters ?? null,
        duration_seconds: set.duration_seconds ?? null,
        custom_metric: set.custom_metric ?? null,
        rep_range: repRangeOf(set),
      })),
    })),
  };
}

/**
 * The body for PUT /v1/routines/{id}. The PUT replaces the whole routine, so everything is sent back.
 * Hevy rejects rep_range: null, so the key is left out when there is no range.
 */
export function buildPutBody(routine: HevyRoutine, notesPerExercise: string[][]): HevyPutBody {
  return {
    routine: {
      title: routine.title,
      folder_id: routine.folder_id,
      notes: routine.notes ?? "",
      exercises: routine.exercises.map((ex, i) => ({
        exercise_template_id: ex.exercise_template_id,
        superset_id: ex.superset_id ?? null,
        rest_seconds: ex.rest_seconds ?? null,
        pinned_notes: (notesPerExercise[i] ?? []).map((content) => ({ content })),
        sets: ex.sets.map((set) => {
          const out: HevyPutSet = {
            type: set.type,
            weight_kg: set.weight_kg ?? null,
            reps: set.reps ?? null,
            distance_meters: set.distance_meters ?? null,
            duration_seconds: set.duration_seconds ?? null,
            custom_metric: set.custom_metric ?? null,
          };
          const range = repRangeOf(set);
          if (range !== null) {
            out.rep_range = range;
          }
          return out;
        }),
      })),
    },
  };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, i) => deepEqual(value, b[i]))
    );
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]))
  );
}

/** True when two routine shapes are identical. */
export function sameShape(a: RoutineShape, b: RoutineShape): boolean {
  return deepEqual(a, b);
}

/** True when two per-exercise note lists are identical. */
export function sameNotes(a: string[][], b: string[][]): boolean {
  return deepEqual(a, b);
}
