import "server-only";
import { localDateString } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { hevyFetch } from "@/lib/hevy/client";
import { HevyApiError } from "@/lib/hevy/errors";
import type { TimedWorkout } from "@/lib/freshness";
import type { ExerciseInfos, LoggedExercise, Weighing } from "@/lib/stats";
import { loadTimezone, readClock } from "@/lib/targets-server";
import type { WeightUnit } from "@/lib/units";
import { compactExercises, foldEvents, type HevyWorkout, type HevyWorkoutEvent } from "@/lib/workout-data";

const PAGE_SIZE = 10;
const TEMPLATES_PER_PAGE = 100;
/** Pages of the first import per request, so each request stays short and the screen can show progress. */
const PAGES_PER_STEP = 8;
const CONCURRENCY = 4;
/** Longer than a request can run (maxDuration of the sync route), so two steps never overlap. */
const LOCK_MS = 75_000;
/** A fully loaded history is not checked again within this time. */
const CHECK_EVERY_MS = 60_000;
/** Events are asked from a bit earlier than the last check, against clock differences. */
const OVERLAP_MS = 5 * 60_000;
/** Supabase returns at most this many rows per request. */
const ROWS = 1000;

export type SyncStep = {
  /** The whole history is in. */
  done: boolean;
  /** Something changed, so the data has to be read again. */
  changed: boolean;
  pages: number;
  pageCount: number | null;
};

type SyncRow = {
  events_since: string;
  next_page: number | null;
  page_count: number | null;
  lock_until: string | null;
  checked_at: string | null;
};

async function inParallel<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = await run(items[i] as T);
      } catch (e) {
        // One failure ends the work: after a 429 the others must not go on asking.
        next = items.length;
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return results;
}

async function saveWorkouts(userId: string, workouts: readonly HevyWorkout[]): Promise<void> {
  if (workouts.length === 0) return;
  // One row per workout, also when it was on two pages because a new one came in meanwhile.
  const rows = new Map(
    workouts.map((workout) => [
      workout.id,
      {
        user_id: userId,
        workout_id: workout.id,
        started_at: workout.start_time,
        title: workout.title ?? "",
        exercises: compactExercises(workout),
      },
    ]),
  );
  const { error } = await getDb().from("workouts").upsert([...rows.values()], { onConflict: "user_id,workout_id" });
  if (error) throw new Error("Could not store workouts");
}

type Template = { id: string; type: string; primary_muscle_group: string; secondary_muscle_groups?: string[] };

const saveExerciseInfo = (userId: string, workouts: readonly HevyWorkout[]) =>
  saveInfoOf(userId, workouts.flatMap((workout) => (workout.exercises ?? []).map((e) => e.exercise_template_id)));

/** Looks up type and muscle groups of exercises that were not seen before. */
export async function saveInfoOf(userId: string, templateIds: readonly string[]): Promise<void> {
  const used = new Set(templateIds);
  if (used.size === 0) return;
  const db = getDb();
  const { data, error } = await db.from("exercise_info").select("template_id").eq("user_id", userId).limit(ROWS);
  if (error) throw new Error("Could not load exercises");
  for (const row of data ?? []) used.delete(String(row.template_id));
  if (used.size === 0) return;

  const found = await inParallel([...used], (id) => fetchTemplate(userId, id));
  const { error: saveError } = await db.from("exercise_info").upsert(
    found.map((template, i) => ({
      user_id: userId,
      template_id: [...used][i],
      type: template.type ?? "weight_reps",
      muscle: template.primary_muscle_group ?? "other",
      secondary_muscles: template.secondary_muscle_groups ?? [],
    })),
    { onConflict: "user_id,template_id" },
  );
  if (saveError) throw new Error("Could not store exercises");
}

async function fetchTemplate(userId: string, id: string): Promise<Template> {
  try {
    return await hevyFetch<Template>(userId, `/v1/exercise_templates/${encodeURIComponent(id)}`);
  } catch (e) {
    // A custom exercise the user deleted later: its sets still count.
    if (e instanceof HevyApiError && e.status === 404) return { id, type: "weight_reps", primary_muscle_group: "other" };
    throw e;
  }
}

/**
 * Exercises from before Muscles existed have no assisting muscles yet. Reads them from Hevy's list of exercises, 100
 * at a time: a handful of requests, once. Returns whether anything was filled in.
 */
async function fillSecondaryMuscles(userId: string): Promise<boolean> {
  const db = getDb();
  const { data, error } = await db
    .from("exercise_info")
    .select("template_id, type, muscle")
    .eq("user_id", userId)
    .is("secondary_muscles", null)
    .limit(ROWS);
  if (error) throw new Error("Could not load exercises");
  const rows = (data ?? []) as { template_id: string; type: string; muscle: string }[];
  if (rows.length === 0) return false;

  type Page = { page_count: number; exercise_templates?: Template[] };
  const load = (page: number) => hevyFetch<Page>(userId, `/v1/exercise_templates?page=${page}&pageSize=${TEMPLATES_PER_PAGE}`);
  const first = await load(1);
  const rest = await inParallel(Array.from({ length: Math.max(0, first.page_count - 1) }, (_, i) => i + 2), load);
  const listed = new Map([first, ...rest].flatMap((page) => (page.exercise_templates ?? []).map((template) => [template.id, template] as const)));

  // Only the new column changes: type and main muscle stay as Progress knows them.
  const fill = (row: (typeof rows)[number], template: Template) => ({ user_id: userId, ...row, secondary_muscles: template.secondary_muscle_groups ?? [] });
  const filled = rows.flatMap((row) => {
    const template = listed.get(row.template_id);
    return template ? [fill(row, template)] : [];
  });
  const missing = rows.filter((row) => !listed.has(row.template_id));
  await inParallel(missing, async (row) => {
    filled.push(fill(row, await fetchTemplate(userId, row.template_id)));
  }).catch((e: unknown) => {
    // What did come in is kept; the rest is asked again at the next check.
    console.error("Could not read some exercises", e instanceof Error ? e.message : "");
  });
  if (filled.length === 0) return false;
  const { error: saveError } = await db.from("exercise_info").upsert(filled, { onConflict: "user_id,template_id" });
  if (saveError) throw new Error("Could not store exercises");
  return true;
}

/**
 * One step of keeping the user's workouts up to date. The first import goes page by page over several
 * calls; after that only changes since the last check are read. Safe to call from two screens at once.
 */
export async function syncWorkouts(userId: string): Promise<SyncStep> {
  const db = getDb();
  const { now } = await readClock("UTC");
  const { error: insertError } = await db
    .from("workout_sync")
    .upsert(
      { user_id: userId, events_since: new Date(now.getTime() - OVERLAP_MS).toISOString() },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
  if (insertError) throw new Error("Could not start loading workouts");

  const lock = new Date(now.getTime() + LOCK_MS).toISOString();
  const { data, error } = await db
    .from("workout_sync")
    .update({ lock_until: lock })
    .eq("user_id", userId)
    .or(`lock_until.is.null,lock_until.lt.${now.toISOString()}`)
    .select("events_since, next_page, page_count, lock_until, checked_at")
    .maybeSingle();
  if (error) throw new Error("Could not load workouts");
  if (!data) {
    // Another request is busy with this user.
    const { data: busy } = await db.from("workout_sync").select("next_page, page_count").eq("user_id", userId).maybeSingle();
    return { done: busy?.next_page === null, changed: false, pages: (busy?.next_page ?? 1) - 1, pageCount: busy?.page_count ?? null };
  }

  const row = data as SyncRow;
  const release = async (values: Partial<SyncRow>) => {
    // Only while the lock is still ours.
    const { error: saveError } = await db
      .from("workout_sync")
      .update({ ...values, lock_until: null })
      .eq("user_id", userId)
      .eq("lock_until", lock);
    if (saveError) throw new Error("Could not save the loading state");
  };

  try {
    if (row.next_page !== null) return await importStep(userId, row.next_page, release);
    if (row.checked_at !== null && now.getTime() - Date.parse(row.checked_at) < CHECK_EVERY_MS) {
      await release({});
      return { done: true, changed: false, pages: row.page_count ?? 0, pageCount: row.page_count };
    }
    const applied = await applyEvents(userId, row.events_since);
    // Progress works without it, so a busy Hevy only means trying again at the next check.
    const filled = await fillSecondaryMuscles(userId).catch((e: unknown) => {
      console.error("Could not fill in assisting muscles", e instanceof Error ? e.message : "");
      return false;
    });
    const changed = applied || filled;
    await release({ events_since: new Date(now.getTime() - OVERLAP_MS).toISOString(), checked_at: now.toISOString() });
    return { done: true, changed, pages: row.page_count ?? 0, pageCount: row.page_count };
  } catch (e) {
    await release({}).catch(() => undefined);
    throw e;
  }
}

async function importStep(
  userId: string,
  from: number,
  release: (values: Partial<SyncRow>) => Promise<void>,
): Promise<SyncStep> {
  type Page = { page_count: number; workouts?: HevyWorkout[] };
  const load = async (page: number): Promise<Page> => {
    try {
      return await hevyFetch<Page>(userId, `/v1/workouts?page=${page}&pageSize=${PAGE_SIZE}`);
    } catch (e) {
      // Hevy answers 404 for a page past the end, also page 1 of an empty account.
      if (e instanceof HevyApiError && e.status === 404) return { page_count: 0, workouts: [] };
      throw e;
    }
  };
  const first = await load(from);
  const pageCount = Math.max(first.page_count ?? 0, from - 1);
  const rest = Array.from({ length: PAGES_PER_STEP - 1 }, (_, i) => from + 1 + i).filter((page) => page <= pageCount);
  const pages = [first, ...(await inParallel(rest, load))];
  const workouts = pages.flatMap((page) => page.workouts ?? []);
  await saveWorkouts(userId, workouts);
  await saveExerciseInfo(userId, workouts);

  const loaded = Math.min(from + rest.length, pageCount);
  const done = loaded >= pageCount;
  await release({ next_page: done ? null : loaded + 1, page_count: pageCount });
  return { done, changed: workouts.length > 0, pages: loaded, pageCount };
}

async function applyEvents(userId: string, since: string): Promise<boolean> {
  type Page = { page_count: number; events?: HevyWorkoutEvent[] };
  const events: HevyWorkoutEvent[] = [];
  for (let page = 1; ; page++) {
    let result: Page;
    try {
      result = await hevyFetch<Page>(
        userId,
        `/v1/workouts/events?page=${page}&pageSize=${PAGE_SIZE}&since=${encodeURIComponent(since)}`,
      );
    } catch (e) {
      if (e instanceof HevyApiError && e.status === 404) break;
      throw e;
    }
    events.push(...(result.events ?? []));
    if ((result.events ?? []).length === 0 || page >= result.page_count) break;
  }
  if (events.length === 0) return false;
  const { updated, deleted } = foldEvents(events);
  await saveWorkouts(userId, updated);
  await saveExerciseInfo(userId, updated);
  if (deleted.length > 0) {
    const { error } = await getDb().from("workouts").delete().eq("user_id", userId).in("workout_id", deleted);
    if (error) throw new Error("Could not remove deleted workouts");
  }
  return true;
}

export type GoalRow = {
  id: string;
  kind: "strength" | "bodyweight";
  templateId: string | null;
  title: string;
  startKg: number;
  targetKg: number;
};

export type ProgressData = {
  today: string;
  /** The moment of this answer, and the user's time zone: for how fresh each muscle is. */
  now: string;
  timezone: string;
  unit: WeightUnit;
  workouts: TimedWorkout[];
  exercises: ExerciseInfos;
  bodyweight: Weighing[];
  goals: GoalRow[];
};

/** Reads every row of a query in blocks, because Supabase cuts off long answers without an error. */
async function readAll<T>(
  query: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += ROWS) {
    const { data, error } = await query(from, from + ROWS - 1);
    if (error) throw new Error("Could not load progress");
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < ROWS) return rows;
  }
}

/** Everything Progress and Goals show, so that filtering needs no further requests. */
export async function loadProgress(userId: string): Promise<ProgressData> {
  const db = getDb();
  const timezone = await loadTimezone(userId);
  const { localDate: today, now } = await readClock(timezone);
  const [workouts, infos, weighings, goals, settings] = await Promise.all([
    readAll<{ started_at: string; title: string; exercises: LoggedExercise[] }>((from, to) =>
      db
        .from("workouts")
        .select("started_at, title, exercises")
        .eq("user_id", userId)
        .order("started_at")
        .order("workout_id")
        .range(from, to),
    ),
    readAll<{ template_id: string; type: string; muscle: string; secondary_muscles: string[] | null }>((from, to) =>
      db.from("exercise_info").select("template_id, type, muscle, secondary_muscles").eq("user_id", userId).order("template_id").range(from, to),
    ),
    readAll<{ date: string; weight_kg: number | string }>((from, to) =>
      db.from("bodyweight").select("date, weight_kg").eq("user_id", userId).order("date").range(from, to),
    ),
    readAll<{ id: string; kind: GoalRow["kind"]; template_id: string | null; title: string; start_kg: number | string; target_kg: number | string }>(
      (from, to) =>
        db
          .from("goals")
          .select("id, kind, template_id, title, start_kg, target_kg")
          .eq("user_id", userId)
          .order("created_at")
          .order("id")
          .range(from, to),
    ),
    db.from("settings").select("unit").eq("user_id", userId).maybeSingle(),
  ]);
  if (settings.error) throw new Error("Could not load progress");

  // The newest name wins when an exercise was renamed.
  const titles = new Map(workouts.flatMap((workout) => workout.exercises.map((e) => [e.id, e.title] as const)));
  return {
    today,
    now: now.toISOString(),
    timezone,
    unit: settings.data?.unit === "lb" ? "lb" : "kg",
    // A workout can be logged with a date that is still to come. It counts from that day on.
    workouts: workouts
      .map((workout) => ({
        date: localDateString(new Date(workout.started_at), timezone),
        startedAt: workout.started_at,
        title: workout.title,
        exercises: workout.exercises,
      }))
      .filter((workout) => workout.date <= today),
    exercises: Object.fromEntries(
      infos.map((info) => [
        info.template_id,
        { title: titles.get(info.template_id) ?? "Exercise", type: info.type, muscle: info.muscle, secondaryMuscles: info.secondary_muscles },
      ]),
    ),
    bodyweight: weighings.map((row) => [row.date, Number(row.weight_kg)] as const),
    goals: goals.map((goal) => ({
      id: goal.id,
      kind: goal.kind,
      templateId: goal.template_id,
      title: goal.title,
      startKg: Number(goal.start_kg),
      targetKg: Number(goal.target_kg),
    })),
  };
}
