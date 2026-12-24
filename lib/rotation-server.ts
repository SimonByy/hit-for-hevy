import "server-only";
import { getDb } from "@/lib/db";
import { hevyFetch } from "@/lib/hevy/client";
import { HevyApiError } from "@/lib/hevy/errors";
import {
  finishedSteps,
  forecast,
  forecastWeek,
  matchRoutine,
  parseSlots,
  WEEK_DAYS,
  type DayPlan,
  type PlanMode,
  type Slot,
} from "@/lib/rotation";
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
/** Choices are kept this long. */
const CHOICE_DAYS = 60;

/** week: seven steps, or empty when fixed days were never used. */
export type PlanSettings = { mode: PlanMode; rotation: Slot[]; week: Slot[] };

export async function loadPlanSettings(userId: string): Promise<PlanSettings> {
  const { data, error } = await getDb().from("settings").select("rotation, week, plan_mode").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Could not load the plan");
  const week = parseSlots(data?.week);
  return { mode: data?.plan_mode === "week" ? "week" : "rotation", rotation: parseSlots(data?.rotation), week: week.length === WEEK_DAYS ? week : [] };
}

/** Saves the parts that are given and leaves the others. */
export async function savePlan(userId: string, { mode, rotation, week }: Partial<PlanSettings>): Promise<boolean> {
  const { error } = await getDb()
    .from("settings")
    .update({
      ...(mode === undefined ? {} : { plan_mode: mode }),
      ...(rotation === undefined ? {} : { rotation }),
      ...(week === undefined ? {} : { week }),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  return !error;
}

/** The newest workouts in Hevy, at least back to the last one that belongs to the plan. */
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
  plan: PlanSettings;
  /** The steps in use: of the rotation, or of the week with fixed days. */
  slots: Slot[];
  /** The workout picked for today although it was a rest day. */
  own: { routineId: string; title: string } | null;
  /** Today's workout was moved or skipped: a rest day by choice. */
  putOff: boolean;
  /** From today on. Empty when Hevy could not be asked: without the last workout, what comes next is a guess. */
  days: Map<string, DayPlan>;
  workouts: RecentWorkout[];
  /** Days on which the user chose to train as planned, after a rough night or a break. */
  plannedDates: Set<string>;
  hevyError: unknown;
};

/** The rotation, what was logged, and the plan that follows from it. */
export async function loadRotationState(userId: string, timezone: string, today: string): Promise<RotationState> {
  const db = getDb();
  const plan = await loadPlanSettings(userId);
  const slots = plan.mode === "week" ? plan.week : plan.rotation;
  const [choices, recent] = await Promise.all([
    db
      .from("day_choices")
      .select("date, choice, schedule_overrides(date, routine_id, routine_title)")
      .eq("user_id", userId)
      .gte("date", addDays(today, -CHOICE_DAYS)),
    loadRecent(userId, slots).then(
      (workouts) => ({ workouts, error: null as unknown }),
      (error: unknown) => ({ workouts: [] as RecentWorkout[], error: error ?? new Error("Hevy") }),
    ),
  ]);
  if (choices.error) throw new Error("Could not load choices");

  const rows = (choices.data ?? []) as unknown as {
    date: string;
    choice: string;
    schedule_overrides: { date: string; routine_id: string | null; routine_title: string | null }[];
  }[];
  const skips = rows
    .filter((row) => row.choice === "skip" && String(row.date) >= addDays(today, -SKIP_DAYS))
    .flatMap((row) =>
      row.schedule_overrides.flatMap(({ date, routine_id, routine_title }) =>
        routine_id === null ? [] : [{ date: String(date), routineId: routine_id, title: routine_title ?? "" }],
      ),
    );
  // On a day with an own workout, the choice of a rough night can replace "own"; the workout stays with it.
  const picked = rows.find((row) => String(row.date) === today && row.choice !== "skip" && row.choice !== "move")?.schedule_overrides[0];
  const own = picked?.routine_id ? { routineId: picked.routine_id, title: picked.routine_title ?? "" } : null;
  const putOff = rows.some((row) => String(row.date) === today && (row.choice === "skip" || row.choice === "move"));
  const plannedDates = new Set(rows.filter((row) => row.choice === "train").map((row) => String(row.date)));
  if (recent.error !== null) return { plan, slots, own, putOff, plannedDates, days: new Map(), workouts: [], hevyError: recent.error };

  const moved = new Set(rows.filter((row) => row.choice === "move").map((row) => String(row.date)));
  const done = finishedSteps(recent.workouts, skips, slots, timezone, today);
  const days = plan.mode === "week" ? forecastWeek(slots, done, today, { moved, own }) : forecast(slots, done, today, moved.has(today), own);
  return { plan, slots, own, putOff, plannedDates, days, workouts: recent.workouts, hevyError: null };
}
