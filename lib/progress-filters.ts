import { METRICS, MUSCLES, PERIODS, type ExerciseCount, type Metric, type Muscle, type Period } from "@/lib/stats";

export const VIEWS = ["overall", "muscle", "exercise", "bodyweight"] as const;
export type View = (typeof VIEWS)[number];

export type Filters = {
  view: View;
  muscles: Muscle[];
  /** Null = the most trained exercise of the chosen muscle groups. */
  exerciseId: string | null;
  period: Period;
  metric: Metric;
};

export const DEFAULT_FILTERS: Filters = { view: "overall", muscles: [], exerciseId: null, period: "3M", metric: "strength" };

export type FilterChange =
  | { type: "view"; view: View }
  | { type: "muscle"; muscle: Muscle }
  | { type: "onlyMuscle"; muscle: Muscle }
  | { type: "exercise"; id: string | null }
  | { type: "period"; period: Period }
  | { type: "metric"; metric: Metric };

/** Applies one tap. Keeps the layers consistent: an exercise outside the chosen groups is let go. */
export function changeFilters(filters: Filters, change: FilterChange, muscleOfExercise: (id: string) => Muscle | null): Filters {
  switch (change.type) {
    case "view":
      return { ...filters, view: change.view };
    case "muscle": {
      const muscles = filters.muscles.includes(change.muscle)
        ? filters.muscles.filter((muscle) => muscle !== change.muscle)
        : MUSCLES.filter((muscle) => muscle === change.muscle || filters.muscles.includes(muscle));
      const current = filters.exerciseId === null ? null : muscleOfExercise(filters.exerciseId);
      const fits = muscles.length === 0 || (current !== null && muscles.includes(current));
      return { ...filters, muscles, exerciseId: fits ? filters.exerciseId : null };
    }
    case "onlyMuscle":
      return { ...filters, view: "muscle", muscles: [change.muscle], exerciseId: null };
    case "exercise": {
      if (change.id === null) return { ...filters, exerciseId: null };
      const muscle = muscleOfExercise(change.id);
      const fits = filters.muscles.length === 0 || (muscle !== null && filters.muscles.includes(muscle));
      return { ...filters, view: "exercise", exerciseId: change.id, muscles: fits ? filters.muscles : [] };
    }
    case "period":
      return { ...filters, period: change.period };
    case "metric":
      return { ...filters, metric: change.metric };
  }
}

/** Reads stored filters. Anything unknown falls back to the default. */
export function parseFilters(text: string | null): Filters {
  let raw: unknown = null;
  try {
    raw = text === null ? null : JSON.parse(text);
  } catch {
    return DEFAULT_FILTERS;
  }
  if (typeof raw !== "object" || raw === null) return DEFAULT_FILTERS;
  const value = raw as Record<string, unknown>;
  const pick = <T extends string>(options: readonly T[], found: unknown, fallback: T): T =>
    options.includes(found as T) ? (found as T) : fallback;
  return {
    view: pick(VIEWS, value.view, DEFAULT_FILTERS.view),
    muscles: MUSCLES.filter((muscle) => Array.isArray(value.muscles) && value.muscles.includes(muscle)),
    exerciseId: typeof value.exerciseId === "string" ? value.exerciseId : null,
    period: pick(PERIODS, value.period, DEFAULT_FILTERS.period),
    metric: pick(METRICS, value.metric, DEFAULT_FILTERS.metric),
  };
}

export type SearchHit = { kind: "muscle"; muscle: Muscle } | { kind: "exercise"; exercise: ExerciseCount };

const MAX_HITS = 8;
/** Everyday words for a group that its name does not contain. */
const MUSCLE_WORDS: Record<Muscle, string> = {
  Chest: "chest pecs",
  Back: "back lats traps",
  Shoulders: "shoulders delts",
  Arms: "arms biceps triceps forearms",
  Legs: "legs quads quadriceps hamstrings glutes calves",
  Core: "core abs abdominals",
  Other: "other",
};

/** What lifters type for names that Hevy writes out. */
const SHORT_NAMES = new Map([
  ["sldl", "straight leg deadlift"],
  ["rdl", "romanian deadlift"],
  ["ohp", "overhead press"],
]);

const wordsOf = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean).flatMap((word) => SHORT_NAMES.get(word)?.split(" ") ?? word);
const inTitle = (words: readonly string[], title: string) => words.every((word) => title.toLowerCase().includes(word));
const isMuscle = (words: readonly string[], muscle: Muscle) => words.every((word) => MUSCLE_WORDS[muscle].split(" ").some((w) => w.startsWith(word)));

/** The exercises of one muscle group (or all) whose name or muscle group has every typed word. */
export function filterExercises<T extends { title: string; muscle: Muscle }>(exercises: readonly T[], text: string, muscle: Muscle | null): T[] {
  const words = wordsOf(text);
  return exercises.filter((e) => (muscle === null || e.muscle === muscle) && (inTitle(words, e.title) || isMuscle(words, e.muscle)));
}

/** Muscle groups and logged exercises that contain every typed word. Most trained exercises first. */
export function search(text: string, exercises: readonly ExerciseCount[]): SearchHit[] {
  const words = wordsOf(text);
  if (words.length === 0) return [];
  const groups = MUSCLES.filter((muscle) => exercises.some((e) => e.muscle === muscle) && isMuscle(words, muscle));
  return [
    ...groups.map((muscle) => ({ kind: "muscle" as const, muscle })),
    ...exercises.filter((exercise) => inTitle(words, exercise.title)).map((exercise) => ({ kind: "exercise" as const, exercise })),
  ].slice(0, MAX_HITS);
}

