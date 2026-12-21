import "server-only";
import { generateRequestDetails } from "web-push";
import { localDateString } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { workoutsOn } from "@/lib/days";
import { hevyFetch } from "@/lib/hevy/client";
import { HevyDisconnectedError } from "@/lib/hevy/errors";
import { loadHitsOrSets } from "@/lib/hits-server";
import { isDue, isNews, isPushService, localTime, reminderText, workoutText } from "@/lib/reminder";
import { matchRoutine, planOn } from "@/lib/rotation";
import { loadRotationState, type RecentWorkout } from "@/lib/rotation-server";
import { readClock } from "@/lib/targets-server";
import { loadTodayContext } from "@/lib/today-server";

export type Device = { endpoint: string; p256dh: string; auth: string };
/** url: the page it opens, Today when left out. */
type Message = { title: string; body: string; url?: string };

const CONCURRENCY = 5;
/** The newest ones count: nobody has more phones than this. */
const MAX_DEVICES = 5;
/** Seconds the push service keeps it for a phone that is off. */
const KEEP_SECONDS = 3 * 60 * 60;
const TIMEOUT_MS = 10_000;

/** Sends one message to one device. "gone" = the device no longer wants them. */
export async function sendPush(device: Device, message: Message): Promise<"sent" | "gone" | "failed"> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.NEXT_PUBLIC_APP_URL;
  if (!publicKey || !privateKey || !subject || !isPushService(device.endpoint)) return "failed";
  try {
    const request = generateRequestDetails(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(message),
      // Push services want a real web address here, also when the app runs on this computer.
      { vapidDetails: { subject: subject.startsWith("https:") ? subject : "https://hit-for-hevy.vercel.app", publicKey, privateKey }, TTL: KEEP_SECONDS },
    );
    const response = await fetch(request.endpoint, {
      method: request.method,
      headers: Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name, String(value)])),
      body: request.body ? new Uint8Array(request.body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404 || response.status === 410) return "gone";
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

/** Sends a message to every device of a user and forgets devices that are gone. True when one got it, or none is left. */
async function sendToUser(userId: string, message: Message): Promise<boolean> {
  const db = getDb();
  const { data, error } = await db
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(MAX_DEVICES);
  if (error) return false;
  const results = await Promise.all(
    ((data ?? []) as Device[]).map(async (device) => {
      const result = await sendPush(device, message);
      if (result === "gone") await db.from("push_subscriptions").delete().eq("endpoint", device.endpoint).eq("user_id", userId);
      return result;
    }),
  );
  if (results.every((result) => result === "gone")) {
    // No phone left to remind, so Settings shows it as off. A phone added in the meantime keeps it on.
    const left = await db.from("push_subscriptions").select("endpoint").eq("user_id", userId).limit(1);
    if (left.data?.length === 0) await db.from("settings").update({ reminder_time: null, workout_alert: false }).eq("user_id", userId);
    return true;
  }
  return results.includes("sent");
}

type Due = { userId: string; timezone: string; today: string; before: string | null };

/** Sends every reminder whose time has come. Safe to call at any moment and twice at once: each goes out once a day. */
export async function sendDueReminders(): Promise<void> {
  const { now } = await readClock("UTC");
  const { data, error } = await getDb()
    .from("settings")
    .select("user_id, reminder_time, reminder_sent_on, users!inner(timezone)")
    .not("reminder_time", "is", null)
    .not("onboarded_at", "is", null);
  if (error) throw new Error("Could not load the reminders");
  const rows = (data ?? []) as unknown as { user_id: string; reminder_time: string; reminder_sent_on: string | null; users: { timezone: string } }[];
  const due = rows.flatMap((row): Due[] => {
    const { timezone } = row.users;
    const today = localDateString(now, timezone);
    return isDue({ time: row.reminder_time, sentOn: row.reminder_sent_on }, { date: today, time: localTime(now, timezone) })
      ? [{ userId: row.user_id, timezone, today, before: row.reminder_sent_on }]
      : [];
  });
  for (let i = 0; i < due.length; i += CONCURRENCY) {
    await Promise.all(due.slice(i, i + CONCURRENCY).map((item) => remind(item).catch(() => undefined)));
  }
}

async function remind({ userId, timezone, today, before }: Due): Promise<void> {
  const db = getDb();
  // Claim the day first, so a second call at the same time does nothing.
  const { data: claimed } = await db
    .from("settings")
    .update({ reminder_sent_on: today })
    .eq("user_id", userId)
    .or(`reminder_sent_on.is.null,reminder_sent_on.neq.${today}`)
    .select("user_id");
  if (!claimed || claimed.length === 0) return;
  const tryAgain = () => db.from("settings").update({ reminder_sent_on: before }).eq("user_id", userId);

  try {
    const { slots, days, workouts, hevyError } = await loadRotationState(userId, timezone, today);
    if (hevyError !== null) {
      // Without Hevy nobody knows what today is. Try again in a few minutes, unless the connection is gone.
      if (!(hevyError instanceof HevyDisconnectedError)) await tryAgain();
      return;
    }
    const plan = planOn(days, today);
    const trained = workoutsOn(today, workouts, timezone).some((workout) => matchRoutine(workout, slots) !== null);
    if (plan.routineId === null || trained) return;
    if (!(await sendToUser(userId, reminderText(plan.title ?? "")))) await tryAgain();
  } catch {
    await tryAgain();
  }
}

/** Hevy is asked at most once in this time per user, however often the address is called. */
const CHECK_EVERY_MS = 4 * 60_000;
type Saved = RecentWorkout & { created_at?: string | null; end_time?: string | null };

/** A word after a workout: looks whether someone saved one in Hevy, and tells them their PRs and targets. Each workout once. */
export async function sendWorkoutAlerts(): Promise<void> {
  const { now } = await readClock("UTC");
  const { data, error } = await getDb()
    .from("settings")
    .update({ workout_checked_at: now.toISOString() })
    .eq("workout_alert", true)
    .not("onboarded_at", "is", null)
    .or(`workout_checked_at.is.null,workout_checked_at.lt.${new Date(now.getTime() - CHECK_EVERY_MS).toISOString()}`)
    .select("user_id, workout_alert_id");
  if (error) throw new Error("Could not load the workout alerts");
  const users = (data ?? []) as { user_id: string; workout_alert_id: string | null }[];
  for (let i = 0; i < users.length; i += CONCURRENCY) {
    await Promise.all(users.slice(i, i + CONCURRENCY).map((user) => alertUser(user.user_id, user.workout_alert_id, now).catch(() => undefined)));
  }
}

async function alertUser(userId: string, before: string | null, now: Date): Promise<void> {
  const newest = await hevyFetch<{ workouts?: Saved[] }>(userId, "/v1/workouts?page=1&pageSize=1");
  const workout = newest.workouts?.[0];
  if (workout === undefined || workout.id === before || !isNews(workout, now)) return;

  const db = getDb();
  // Claim the workout first, so a second call at the same time does nothing.
  const { data: claimed } = await db
    .from("settings")
    .update({ workout_alert_id: workout.id })
    .eq("user_id", userId)
    .or(`workout_alert_id.is.null,workout_alert_id.neq.${JSON.stringify(workout.id)}`)
    .select("user_id");
  if (!claimed || claimed.length === 0) return;
  const tryAgain = () => db.from("settings").update({ workout_alert_id: before }).eq("user_id", userId);

  try {
    const ctx = await loadTodayContext(userId);
    if (ctx.hevyError !== null) {
      await tryAgain();
      return;
    }
    const date = localDateString(new Date(workout.start_time), ctx.timezone);
    // The one from the plan, so its title and sets are the same as on Today.
    const found = ctx.recentWorkouts.find((recent) => recent.id === workout.id) ?? { ...workout, title: workout.title ?? "" };
    const text = workoutText(found.title, await loadHitsOrSets(userId, ctx, date, found), date === ctx.today);
    if (!(await sendToUser(userId, { ...text, url: `/today/${date}` }))) await tryAgain();
  } catch {
    await tryAgain();
  }
}
