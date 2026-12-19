import "server-only";
import { getDb } from "@/lib/db";
import { hevyFetch } from "@/lib/hevy/client";
import { HevyApiError } from "@/lib/hevy/errors";
import { finishedSteps, forecast, matchRoutine, parseSlots, type DayPlan, type Slot } from "@/lib/rotation";
import { addDays } from "@/lib/schedule";
import type { HevyWorkout } from "@/lib/workout-data";

export type RecentWorkout = HevyWorkout & { title: string; routine_id?: string | null };

const PAGE_SIZE = 10;
/** 20 workouts: enough for this and last week, also with a few days of two workouts. */
const FIRST_PAGES = 2;
/** How far back to look for the last workout of the rotation, when others (like runs) came after it. */
const MAX_PAGES = 8;
/** A skip older than this can't matter: the workouts after it decide. */
const SKIP_DAYS = 30;

export async function loadSlots(userId: string): Promise<Slot[]> {
  const { data, error } = await getDb().from("settings").select("rotation").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Could not load the rotation");
  return parseSlots(data?.rotation);
}

export async function saveSlots(userId: string, slots: readonly Slot[]): Promise<boolean> {
  const { error } = await getDb()
    .from("settings")
    .update({ rotation: slots, updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  return !error;
}

/** The newest workouts in Hevy, at least back to the last one that belongs to the rotation. */
async function loadRecent(userId: string, slots: readonly Slot[]): Promise<RecentWorkout[]> {
  const load = async (page: number) => {
    try {
      const result = await hevyFetch<{ workouts?: RecentWorkout[] }>(userId, `/v1/workouts?page=${page}&pageSize=${PAGE_SIZE}`);
      return (result.workouts ?? []).map((workout) => ({ ...workout, title: workout.title ?? "" }));
    } catch (e) {
      // Hevy answers 404 for a page past the end, also page 1 of an empty account.
      if (e instanceof HevyApiError && e.status === 404) return [];
      throw e;
    }
  };
  const workouts = (await Promise.all(Array.from({ length: FIRST_PAGES }, (_, i) => load(i + 1)))).flat();
  const hasWorkout = slots.some((slot) => slot.routineId !== null);
  for (let page = FIRST_PAGES + 1; hasWorkout && page <= MAX_PAGES; page++) {
    if (workouts.length < (page - 1) * PAGE_SIZE || workouts.some((workout) => matchRoutine(workout, slots) !== null)) break;
    workouts.push(...(await load(page)));
  }
  return workouts;
}

export type RotationState = {
  slots: Slot[];
  /** From today on. Empty when Hevy could not be asked: without the last workout, what comes next is a guess. */
  days: Map<string, DayPlan>;
  workouts: RecentWorkout[];
  hevyError: unknown;
};

/** The rotation, what was logged, and the plan that follows from it. */
export async function loadRotationState(userId: string, timezone: string, today: string): Promise<RotationState> {
  const db = getDb();
  const slots = await loadSlots(userId);
  const [choices, recent] = await Promise.all([
    db
      .from("day_choices")
      .select("date, choice, schedule_overrides(date, routine_id, routine_title)")
      .eq("user_id", userId)
      .in("choice", ["move", "skip"])
      .gte("date", addDays(today, -SKIP_DAYS)),
    loadRecent(userId, slots).then(
      (workouts) => ({ workouts, error: null as unknown }),
      (error: unknown) => ({ workouts: [] as RecentWorkout[], error: error ?? new Error("Hevy") }),
    ),
  ]);
  if (choices.error) throw new Error("Could not load choices");
  if (recent.error !== null) return { slots, days: new Map(), workouts: [], hevyError: recent.error };

  const rows = (choices.data ?? []) as unknown as {
    date: string;
    choice: string;
    schedule_overrides: { date: string; routine_id: string | null; routine_title: string | null }[];
  }[];
  const skips = rows
    .filter((row) => row.choice === "skip")
    .flatMap((row) =>
      row.schedule_overrides.flatMap(({ date, routine_id, routine_title }) =>
        routine_id === null ? [] : [{ date: String(date), routineId: routine_id, title: routine_title ?? "" }],
      ),
    );
  const moved = rows.some((row) => row.choice === "move" && String(row.date) === today);
  const done = finishedSteps(recent.workouts, skips, slots, timezone, today);
  return { slots, days: forecast(slots, done, today, moved), workouts: recent.workouts, hevyError: null };
}
