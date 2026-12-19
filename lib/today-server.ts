import "server-only";
import { getDb } from "@/lib/db";
import { hevyFetch } from "@/lib/hevy/client";
import { formatLastReceived, RETENTION_DAYS } from "@/lib/health";
import {
  BASELINE_DAYS,
  badNightsInARow,
  isRoughNight,
  JUDGED_NIGHTS,
  judgeNight,
  pickNightSample,
  type NightSample,
  type Rating,
} from "@/lib/recovery";
import type { RoughChoice } from "@/lib/progression";
import { addDays, effectiveDay, planMove, type DayPlan, type MovePlan, type Override, type WeeklySchedule } from "@/lib/schedule";
import { loadTimezone, readClock, type TargetOptions } from "@/lib/targets-server";
import { isLoggedToday, nextTrainingDay, resolveChoice, showRoughPanel, type DayChoice } from "@/lib/today";
import { loadSchedule } from "@/lib/viewer-server";

/** Everything Today and the write path need to know about today, computed in one place. */
export type TodayContext = {
  timezone: string;
  today: string;
  weekly: WeeklySchedule;
  overrides: Override[];
  /** The routine of today after moves and skips. routineId null = rest day. */
  plan: DayPlan;
  training: boolean;
  /** Today's workout is already in Hevy (any workout that started today). */
  logged: boolean;
  /** The stored choice for today, if any. */
  stored: DayChoice | null;
  /** Manual rating of last night (today's date), if any. */
  rating: Rating | null;
  rough: ReturnType<typeof isRoughNight>;
  /** The rough-night panel is shown. */
  panel: boolean;
  /** The rule-1 choice used for the targets. */
  choice: RoughChoice;
  /** Local dates of bad nights in the last 60 days, today included. */
  badNightDates: Set<string>;
  badNightsInARow: number;
  /** What Move would do today. Only set on a training day. */
  move: MovePlan | null;
  /** Health sample for today's date, if any. */
  health: NightSample | null;
  /** The next training day: on a rest day, or once today's routine is logged. */
  nextTraining: { date: string; title: string } | null;
  /** Apple Health is connected, through the Shortcut or another app. */
  healthConnected: boolean;
  /** The user uses the HIT Health Shortcut, so HIT may start it. */
  shortcutConnected: boolean;
  /** When Apple Health data last arrived ("today 07:12"), if ever. */
  healthLastReceived: string | null;
  /** Health samples of every source, far enough back for the baselines. */
  samples: NightSample[];
  /** The newest workouts in Hevy (up to 10). Empty when Hevy could not be asked. */
  recentWorkouts: RecentWorkout[];
};

export type RecentWorkout = { title: string; start_time: string; routine_id?: string | null };

function numberOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/**
 * The newest workouts in Hevy, for "logged today" and the past days. If Hevy cannot be asked,
 * Today still loads and no day counts as logged.
 */
async function loadRecentWorkouts(userId: string): Promise<RecentWorkout[]> {
  try {
    const page = await hevyFetch<{ workouts?: RecentWorkout[] }>(userId, "/v1/workouts?page=1&pageSize=10");
    return page.workouts ?? [];
  } catch {
    return [];
  }
}

/** Loads the day for one user. Reads the clock in the user's time zone. */
export async function loadTodayContext(userId: string): Promise<TodayContext> {
  const timezone = await loadTimezone(userId);
  const { localDate: today, now } = await readClock(timezone);
  const db = getDb();
  const since = addDays(today, -RETENTION_DAYS);
  // Health samples reach back far enough for the 28-day baseline of the oldest judged night.
  const sampleSince = addDays(today, -(RETENTION_DAYS + BASELINE_DAYS));

  const [schedule, overrideRows, choiceRow, sampleRows, ratingRows, healthToken] = await Promise.all([
    loadSchedule(userId),
    db
      .from("schedule_overrides")
      .select("date, routine_id, routine_title, choice_id")
      .eq("user_id", userId)
      .gte("date", addDays(today, -7))
      .lte("date", addDays(today, 14))
      .order("created_at", { ascending: true }),
    db.from("day_choices").select("choice").eq("user_id", userId).eq("date", today).maybeSingle(),
    db.from("health_samples").select("date, source, sleep_minutes, hrv_ms, resting_hr").eq("user_id", userId).gte("date", sampleSince),
    db.from("sleep_ratings").select("date, rating").eq("user_id", userId).gte("date", since),
    db.from("health_tokens").select("last_received_at, shortcut_token_hash").eq("user_id", userId).maybeSingle(),
  ]);
  if (overrideRows.error || choiceRow.error || sampleRows.error || ratingRows.error || healthToken.error) {
    throw new Error("Could not load today");
  }

  const weekly: WeeklySchedule = new Map<number, { routineId: string; title: string }>(
    schedule.map((day) => [day.weekday, { routineId: day.routine_id, title: day.routine_title }]),
  );
  const overrides: Override[] = (overrideRows.data ?? []).map((row) => ({
    date: String(row.date),
    routineId: row.routine_id === null ? null : String(row.routine_id),
    title: row.routine_title === null ? null : String(row.routine_title),
    choiceId: String(row.choice_id),
  }));
  const samples: NightSample[] = (sampleRows.data ?? []).map((row) => ({
    date: String(row.date),
    source: String(row.source),
    sleepMinutes: numberOrNull(row.sleep_minutes),
    hrvMs: numberOrNull(row.hrv_ms),
    restingHr: numberOrNull(row.resting_hr),
  }));
  const ratings = new Map<string, Rating>();
  for (const row of ratingRows.data ?? []) {
    const rating = String(row.rating);
    if (rating === "poor" || rating === "okay" || rating === "good") {
      ratings.set(String(row.date), rating);
    }
  }
  const stored = choiceRow.data ? (String(choiceRow.data.choice) as DayChoice) : null;

  const plan = effectiveDay(today, weekly, overrides);
  const training = plan.routineId !== null;
  const recentWorkouts = await loadRecentWorkouts(userId);
  const logged = plan.routineId !== null ? isLoggedToday(recentWorkouts, timezone, today, plan.routineId) : false;
  const rough = isRoughNight(today, samples, ratings);
  const panel = showRoughPanel({ training, logged, rough: rough.rough });

  const badNightDates = new Set<string>();
  for (let back = 0; back < JUDGED_NIGHTS; back++) {
    const date = addDays(today, -back);
    if (judgeNight(date, samples, ratings.get(date) ?? null).bad) badNightDates.add(date);
  }

  return {
    timezone,
    today,
    weekly,
    overrides,
    plan,
    training,
    logged,
    stored,
    rating: ratings.get(today) ?? null,
    rough,
    panel,
    choice: resolveChoice(panel, stored),
    badNightDates,
    badNightsInARow: badNightsInARow(today, samples, ratings),
    move: training ? planMove(today, weekly, overrides) : null,
    health: pickNightSample(today, samples),
    nextTraining: training && !logged ? null : nextTrainingDay(today, weekly, overrides),
    healthConnected: healthToken.data !== null,
    shortcutConnected: Boolean(healthToken.data?.shortcut_token_hash),
    healthLastReceived:
      healthToken.data?.last_received_at ? formatLastReceived(new Date(String(healthToken.data.last_received_at)), timezone, now) : null,
    samples,
    recentWorkouts,
  };
}

/** The options that the targets need for this day, so Today and Add to Hevy compute the same thing. */
export function targetOptionsOf(ctx: TodayContext): TargetOptions {
  return {
    badNightDates: ctx.badNightDates,
    badNightsInARow: ctx.badNightsInARow,
    choice: ctx.choice,
  };
}
