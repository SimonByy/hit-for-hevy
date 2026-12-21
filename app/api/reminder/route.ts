import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { handledOn, isPushService, localTime, reminderText } from "@/lib/reminder";
import { sendPush, type Device } from "@/lib/reminder-server";
import { loadTimezone, readClock } from "@/lib/targets-server";

const SAVE_ERROR = "Could not save the reminder. Try again.";
const endpoint = z.string().max(1000).refine(isPushService);
/** What is left out stays as it is. time null = no morning reminder. */
const reminder = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  workouts: z.boolean().optional(),
  device: z.object({ endpoint, p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

async function open(request: Request): Promise<string | Response> {
  return assertSameOrigin(request) ?? (await requireUser());
}

/** Adds this device and changes what is sent: the morning reminder and the word after a workout (the same on every device). */
export async function PUT(request: Request) {
  const userId = await open(request);
  if (userId instanceof Response) return userId;
  const parsed = reminder.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", "Check the time and try again.");
  const { time, workouts, device } = parsed.data;
  try {
    const timezone = await loadTimezone(userId);
    const { localDate, now } = await readClock(timezone);
    const db = getDb();
    const saved = await db.from("push_subscriptions").upsert({ ...device, user_id: userId }, { onConflict: "endpoint" });
    if (saved.error) throw saved.error;
    const { data, error } = await db
      .from("settings")
      .update({
        ...(time === undefined
          ? {}
          : { reminder_time: time, reminder_sent_on: time === null ? null : handledOn(time, { date: localDate, time: localTime(now, timezone) }) }),
        ...(workouts === undefined ? {} : { workout_alert: workouts }),
        updated_at: now.toISOString(),
      })
      .eq("user_id", userId)
      .select("reminder_time, workout_alert")
      .single();
    if (error) throw error;
    return Response.json({ time: data.reminder_time === null ? null : String(data.reminder_time).slice(0, 5), workouts: data.workout_alert === true });
  } catch {
    return jsonError(500, "server_error", SAVE_ERROR);
  }
}

/** Turns it off on this device. Without any device left everything is off. */
export async function DELETE(request: Request) {
  const userId = await open(request);
  if (userId instanceof Response) return userId;
  const parsed = z.object({ endpoint: z.string().max(1000) }).safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", SAVE_ERROR);
  const db = getDb();
  const removed = await db.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", parsed.data.endpoint);
  const left = await db.from("push_subscriptions").select("endpoint").eq("user_id", userId).limit(1);
  if (removed.error || left.error) return jsonError(500, "server_error", SAVE_ERROR);
  if (left.data.length === 0) {
    const { error } = await db.from("settings").update({ reminder_time: null, reminder_sent_on: null, workout_alert: false }).eq("user_id", userId);
    if (error) return jsonError(500, "server_error", SAVE_ERROR);
  }
  return Response.json({ ok: true });
}

/** Sends one test to this device, so the user knows it works. */
export async function POST(request: Request) {
  const userId = await open(request);
  if (userId instanceof Response) return userId;
  const parsed = z.object({ endpoint }).safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", "Turn notifications off and on again.");
  const { data } = await getDb()
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", userId)
    .eq("endpoint", parsed.data.endpoint)
    .maybeSingle();
  if (!data) return jsonError(404, "not_found", "Turn notifications off and on again.");
  const result = await sendPush(data as Device, reminderText("Your next workout"));
  return result === "sent" ? Response.json({ ok: true }) : jsonError(502, "not_sent", "Your phone didn't accept it. Turn notifications off and on again.");
}
