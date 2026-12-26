import "server-only";
import { io } from "next/cache";
import { getDb } from "@/lib/db";
import { isoWeekdayInZone, localDateString } from "@/lib/dates";
import { hevyFetch } from "@/lib/hevy/client";
import type { Layoff } from "@/lib/layoff";
import { buildTargetNote, DEFAULT_STYLE } from "@/lib/notes";
import { loadRepRanges } from "@/lib/rep-ranges-server";
import {
  computeTargets,
  explain,
  type Ctx,
  type ExerciseKind,
  type RepRange,
  type RoughChoice,
  type SetTarget,
} from "@/lib/progression";
import {
  kindFromTemplateType,
  planFromExercise,
  rangeOfSets,
  readHistory,
  sessionsAtPlace,
  sessionsFromHistory,
  type HevyExercise,
  type HevyHistoryEntry,
  type HevyRoutine,
} from "@/lib/routine";
import type { WeightUnit } from "@/lib/units";
import type { HevyWorkout } from "@/lib/workout-data";

export const LOOKUP_CONCURRENCY = 3;

/** Exercise template types never change, so they are cached for the life of the server process. */
const templateTypes = new Map<string, string>();

export type TargetOptions = {
  /** Local dates (YYYY-MM-DD) of bad nights. Phase 3 fills this in. */
  badNightDates?: ReadonlySet<string>;
  /** Consecutive bad nights ending last night. Phase 3 fills this in. */
  badNightsInARow?: number;
  choice?: RoughChoice;
  /** The break before this workout, for the choice "ease". */
  layoff?: Layoff | null;
  /** Local dates on which Ease back in counted. */
  easedDates?: ReadonlySet<string>;
  /** The newest workouts, to know which sets belong to which place of an exercise that is in the routine twice. */
  workouts?: readonly HevyWorkout[];
  /** Only the history before this moment (ISO), to see what the targets were then. */
  before?: string;
  /** Answers of Hevy per exercise, shared so nothing is asked twice. */
  inputs?: InputsMemo;
};

export type ExerciseTargets = {
  index: number;
  title: string;
  templateId: string;
  kind: ExerciseKind;
  stepKg: number;
  /** The user's own rep range, or null. */
  customReps: RepRange | null;
  /** What applies without one: the range of the routine, or the default. */
  defaultReps: RepRange;
  targets: SetTarget[];
  explanation: string;
  /** The text for the Hevy note, or null when there is nothing to write. */
  note: string | null;
};

export type RoutineTargets = {
  routine: HevyRoutine;
  exercises: ExerciseTargets[];
};

export type TargetSettings = {
  timezone: string;
  unit: WeightUnit;
  defaultRepRange: { min: number; max: number };
  defaultStepKg: number;
  /** Off: the user picks their own warm-ups, and HIT shows and writes none. */
  adviseWarmups: boolean;
  /** How a line in the Hevy notes looks. */
  noteStyle: string;
  /** Every style HIT ever wrote with, to know its own lines again. */
  noteStylesUsed: string[];
  /** Per-exercise step overrides, keyed by exercise template id. */
  stepOverrides: ReadonlyMap<string, number>;
  /** The user's own rep ranges, keyed by exercise template id. */
  repRanges: ReadonlyMap<string, RepRange>;
};

/** The user's time zone. Throws when the user no longer exists. */
export async function loadTimezone(userId: string): Promise<string> {
  const { data, error } = await getDb().from("users").select("timezone").eq("id", userId).maybeSingle();
  if (error) {
    throw new Error("Could not load user");
  }
  if (!data) {
    throw new Error("User not found");
  }
  return data.timezone;
}

/** Settings and per-exercise step overrides needed to compute targets. */
export async function loadTargetSettings(userId: string): Promise<TargetSettings> {
  const db = getDb();
  const [user, settings, steps, repRanges] = await Promise.all([
    db.from("users").select("timezone").eq("id", userId).maybeSingle(),
    db
      .from("settings")
      .select("unit, rep_min, rep_max, weight_step_kg, advise_warmups, note_style, note_styles_used")
      .eq("user_id", userId)
      .maybeSingle(),
    db.from("exercise_steps").select("exercise_template_id, step_kg").eq("user_id", userId),
    loadRepRanges(userId),
  ]);
  if (user.error || settings.error || steps.error) {
    throw new Error("Could not load settings");
  }
  if (!user.data || !settings.data) {
    throw new Error("Settings not found");
  }
  const overrides = new Map<string, number>();
  for (const row of steps.data ?? []) {
    overrides.set(row.exercise_template_id, Number(row.step_kg));
  }
  return {
    timezone: user.data.timezone,
    unit: settings.data.unit as WeightUnit,
    defaultRepRange: { min: Number(settings.data.rep_min), max: Number(settings.data.rep_max) },
    defaultStepKg: Number(settings.data.weight_step_kg),
    adviseWarmups: settings.data.advise_warmups === true,
    noteStyle: settings.data.note_style ?? DEFAULT_STYLE,
    noteStylesUsed: settings.data.note_styles_used ?? [],
    stepOverrides: overrides,
    repRanges,
  };
}

/** Today in the given time zone. Reads the clock only after io(), as cacheComponents requires. */
export async function readClock(timeZone: string): Promise<{ isoWeekday: number; localDate: string; now: Date }> {
  await io();
  // Local development only: HIT_DEV_NOW pins the clock (used for the screenshots of a training day).
  const pinned = process.env.NODE_ENV !== "production" ? process.env.HIT_DEV_NOW : undefined;
  const now = pinned ? new Date(pinned) : new Date();
  return {
    isoWeekday: isoWeekdayInZone(now, timeZone),
    localDate: localDateString(now, timeZone),
    now,
  };
}

/** Fetches a routine fresh from Hevy. */
export async function fetchRoutine(userId: string, routineId: string): Promise<HevyRoutine> {
  const response = await hevyFetch<{ routine: HevyRoutine }>(userId, `/v1/routines/${encodeURIComponent(routineId)}`);
  return response.routine;
}

async function templateType(userId: string, templateId: string): Promise<string> {
  const key = `${userId}:${templateId}`;
  const cached = templateTypes.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const template = await hevyFetch<{ id: string; title: string; type: string }>(
    userId,
    `/v1/exercise_templates/${encodeURIComponent(templateId)}`,
  );
  templateTypes.set(key, template.type);
  return template.type;
}

/** Runs fn over items with at most `limit` calls in flight. Keeps the order of the results. */
export async function mapWithLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** What Hevy knows about one exercise: its template type and its history. */
type ExerciseInputs = { type: string; entries: HevyHistoryEntry[] };
export type InputsMemo = Map<string, Promise<ExerciseInputs>>;

/** The inputs of an exercise, asked once per memo. */
export function exerciseInputs(userId: string, templateId: string, memo: InputsMemo = new Map()): Promise<ExerciseInputs> {
  const known = memo.get(templateId);
  if (known !== undefined) return known;
  const asked = askInputs(userId, templateId);
  memo.set(templateId, asked);
  return asked;
}

async function askInputs(userId: string, templateId: string): Promise<ExerciseInputs> {
  const type = await templateType(userId, templateId);

  // Skipped kinds never need history. Bodyweight does, to know whether the user adds weight.
  let entries: HevyHistoryEntry[] = [];
  if (kindFromTemplateType(type, true) !== "skip") {
    const history = await hevyFetch<{ exercise_history: HevyHistoryEntry[] }>(
      userId,
      `/v1/exercise_history/${encodeURIComponent(templateId)}`,
    );
    entries = history.exercise_history ?? [];
  }
  return { type, entries };
}

function targetsFromInputs(
  ex: HevyExercise,
  { type, entries: logged }: ExerciseInputs,
  settings: TargetSettings,
  options: TargetOptions,
  routine: HevyRoutine,
): ExerciseTargets {
  const templateId = ex.exercise_template_id;
  const until = options.before === undefined ? Infinity : Date.parse(options.before);
  const { kind, entries } = readHistory(
    type,
    logged.filter((entry) => !(Date.parse(entry.workout_start_time) >= until)),
  );

  const sessions = sessionsFromHistory(entries, options.badNightDates ?? new Set<string>(), settings.timezone, options.easedDates);
  // An exercise that was already trained after the break, in another workout, is not eased twice.
  const since = Date.parse(options.layoff?.since ?? "");
  const trainedSince = sessions.some((session) => Date.parse(session.startTime) > since);
  const stepKg = settings.stepOverrides.get(templateId) ?? settings.defaultStepKg;
  const customReps = settings.repRanges.get(templateId) ?? null;
  const ctx: Ctx = {
    defaultRepRange: settings.defaultRepRange,
    customRepRange: customReps ?? undefined,
    stepKg,
    kind,
    choice: options.choice === "ease" && trainedSince ? "none" : (options.choice ?? "none"),
    layoffDays: options.layoff?.days,
    badNightsInARow: options.badNightsInARow ?? 0,
    unit: settings.unit,
  };
  // Every set keeps its place in the list: changes point at it.
  const targets = computeTargets(planFromExercise(ex), sessionsAtPlace(sessions, routine, ex, options.workouts ?? []), ctx).map(
    (t): SetTarget => (t.type === "warmup" && !settings.adviseWarmups ? { ...t, target: null, reason: "own_warmup" } : t),
  );

  let explanation: string;
  if (kind === "skip") {
    explanation = explain({ type: "normal", label: "", basis: null, target: null, reason: "skipped_kind" }, ctx);
  } else {
    const first =
      targets.find((t) => (t.type === "normal" || t.type === "failure") && t.target !== null) ??
      targets.find((t) => t.target !== null);
    explanation = first ? explain(first, ctx) : "No history for this exercise yet.";
  }

  return {
    index: ex.index,
    title: ex.title,
    templateId,
    kind,
    stepKg,
    customReps,
    defaultReps: rangeOfSets(ex.sets) ?? settings.defaultRepRange,
    targets,
    explanation,
    note: buildTargetNote(targets, settings.unit, settings.noteStyle),
  };
}

/** Targets for every exercise of a routine that is already loaded. One entry per routine exercise, in order. */
export async function computeRoutineTargets(
  userId: string,
  routine: HevyRoutine,
  settings: TargetSettings,
  options: TargetOptions = {},
): Promise<ExerciseTargets[]> {
  return mapWithLimit(routine.exercises, LOOKUP_CONCURRENCY, async (ex) =>
    targetsFromInputs(ex, await exerciseInputs(userId, ex.exercise_template_id, options.inputs), settings, options, routine),
  );
}

/** Loads the routine from Hevy and computes its targets. */
export async function loadRoutineTargets(
  userId: string,
  routineId: string,
  options: TargetOptions = {},
): Promise<RoutineTargets> {
  const routine = await fetchRoutine(userId, routineId);
  const settings = await loadTargetSettings(userId);
  const exercises = await computeRoutineTargets(userId, routine, settings, options);
  return { routine, exercises };
}

/**
 * Targets of one routine for several choices at once (the preview of a later day: Rough night and
 * Good night). Hevy is asked once per exercise; only the rules run per choice.
 */
export async function loadRoutinePreview<C extends RoughChoice>(
  userId: string,
  routineId: string,
  options: Omit<TargetOptions, "choice">,
  choices: readonly C[],
): Promise<{ routine: HevyRoutine; byChoice: Record<C, ExerciseTargets[]> }> {
  const routine = await fetchRoutine(userId, routineId);
  const settings = await loadTargetSettings(userId);
  const inputs = await mapWithLimit(routine.exercises, LOOKUP_CONCURRENCY, (ex) => exerciseInputs(userId, ex.exercise_template_id));
  const byChoice = {} as Record<C, ExerciseTargets[]>;
  for (const choice of choices) {
    byChoice[choice] = routine.exercises.map((ex, i) =>
      targetsFromInputs(ex, inputs[i] as ExerciseInputs, settings, { ...options, choice }, routine),
    );
  }
  return { routine, byChoice };
}
