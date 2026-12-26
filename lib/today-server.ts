import "server-only";
import { getDb } from "@/lib/db";
import { formatLastReceived, RETENTION_DAYS } from "@/lib/health";
import { easedDatesOf, layoffOf, type Layoff } from "@/lib/layoff";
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
import { finishedSteps, planOn, type DayPlan, type Slot } from "@/lib/rotation";
import { loadRotationState, type RecentWorkout } from "@/lib/rotation-server";
import { addDays } from "@/lib/schedule";
import { loadTimezone, readClock, type TargetOptions } from "@/lib/targets-server";
import { choiceOfDay, nextTrainingDay, showRoughPanel, type DayChoice } from "@/lib/today";

/** Everything Today and the write path need to know about today, computed in one place. */
export type TodayContext = {
  timezone: string;
  today: string;
  slots: Slot[];
  /** The plan (rotation or fixed days) has at least one workout. */
  hasRotation: boolean;
  /** Today was a rest day, and the user picked a workout for it. */
  own: boolean;
  /** Fixed days: nothing moves along, and a workout can only move to a free day. */
  fixedDays: boolean;
  canMove: boolean;
  /** The plan from today on, worked out from the rotation and the last workout. */
  days: Map<string, DayPlan>;
  /** Set when Hevy could not be asked: then nobody knows what comes next. */
  hevyError: unknown;
  /** What was logged today, or else the next workout of the rotation. routineId null = rest day. */
  plan: DayPlan;
  training: boolean;
  /** A workout of the rotation is already in Hevy today. */
  logged: boolean;
  /** The stored choice for today, if any. */
  stored: DayChoice | null;
  /** Manual rating of last night (today's date), if any. */
  rating: Rating | null;
  /** Manual ratings per local date, today included. */
  ratings: Map<string, Rating>;
  rough: ReturnType<typeof isRoughNight>;
  /** The rough-night panel is shown. */
  panel: boolean;
  /** Today is the first time of this workout after a break. */
  layoff: Layoff | null;
  /** Recent days on which Ease back in counted. */
  easedDates: Set<string>;
  /** The rule-1 choice used for the targets. */
  choice: RoughChoice;
  /** Local dates of bad nights in the last 60 days, today included. */
  badNightDates: Set<string>;
  badNightsInARow: number;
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
  /** The newest workouts in Hevy. */
  recentWorkouts: RecentWorkout[];
};

function numberOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/** Loads the day for one user. Reads the clock in the user's time zone. */
export async function loadTodayContext(userId: string): Promise<TodayContext> {
  const timezone = await loadTimezone(userId);
  const { localDate: today, now } = await readClock(timezone);
  const db = getDb();
  const since = addDays(today, -RETENTION_DAYS);
  // Health samples reach back far enough for the 28-day baseline of the oldest judged night.
  const sampleSince = addDays(today, -(RETENTION_DAYS + BASELINE_DAYS));

  const [rotation, choiceRow, sampleRows, ratingRows, healthToken] = await Promise.all([
    loadRotationState(userId, timezone, today),
    db.from("day_choices").select("choice").eq("user_id", userId).eq("date", today).maybeSingle(),
    db.from("health_samples").select("date, source, sleep_minutes, hrv_ms, resting_hr").eq("user_id", userId).gte("date", sampleSince),
    db.from("sleep_ratings").select("date, rating").eq("user_id", userId).gte("date", since),
    db.from("health_tokens").select("last_received_at, shortcut_token_hash").eq("user_id", userId).maybeSingle(),
  ]);
  if (choiceRow.error || sampleRows.error || ratingRows.error || healthToken.error) {
    throw new Error("Could not load today");
  }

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

  const { days, workouts: recentWorkouts, slots, hevyError } = rotation;
  const own = rotation.own !== null;
  const fixedDays = rotation.plan.mode === "week";
  const plan = planOn(days, today);
  const training = plan.routineId !== null;
  const logged = finishedSteps(recentWorkouts, [], slots, timezone, today).some((step) => step.date === today);
  const rough = isRoughNight(today, samples, ratings);
  const panel = showRoughPanel({ training, logged, rough: rough.rough });

  const layoff = plan.routineId === null || logged ? null : layoffOf(plan.routineId, today, recentWorkouts, slots, timezone);

  const badNightDates = new Set<string>();
  for (let back = 0; back < JUDGED_NIGHTS; back++) {
    const date = addDays(today, -back);
    if (judgeNight(date, samples, ratings.get(date) ?? null).bad) badNightDates.add(date);
  }

  return {
    timezone,
    today,
    slots,
    hasRotation: slots.some((slot) => slot.routineId !== null),
    own,
    fixedDays,
    canMove: !own && (!fixedDays || planOn(days, addDays(today, 1)).routineId === null),
    days,
    hevyError,
    plan,
    training,
    logged,
    stored,
    rating: ratings.get(today) ?? null,
    ratings,
    rough,
    panel,
    layoff,
    easedDates: easedDatesOf(recentWorkouts, slots, timezone, rotation.plannedDates),
    choice: choiceOfDay({ layoff: layoff !== null, panel, stored }),
    badNightDates,
    badNightsInARow: badNightsInARow(today, samples, ratings),
    health: pickNightSample(today, samples),
    nextTraining: training && !logged ? null : nextTrainingDay(today, days),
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
    layoff: ctx.layoff,
    easedDates: ctx.easedDates,
    workouts: ctx.recentWorkouts,
  };
}
