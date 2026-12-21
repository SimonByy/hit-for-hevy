import "server-only";
import { getDb } from "@/lib/db";
import { isRealDate, isInDateWindow, RETENTION_DAYS } from "@/lib/health";
import type { Rating } from "@/lib/recovery";
import { workoutsOf } from "@/lib/rotation";
import { addDays } from "@/lib/schedule";
import { loadTimezone, readClock } from "@/lib/targets-server";
import { isRestChoice, type DayChoice } from "@/lib/today";
import { loadTodayContext } from "@/lib/today-server";
import { WriteError } from "@/lib/write-server";

const UNDO_FIRST_MESSAGE = "Undo the change for today first.";
const SAVE_MESSAGE = "Could not save your choice. Try again.";

const BUSY_MESSAGE = "Your choice is being saved. Try again.";
const NOT_AVAILABLE_MESSAGE = "Move and Skip are only offered on a rough night.";

/**
 * Stores today's choice. Match and Train only update the row. Move and Skip are only offered on a
 * rough night (the panel). Move keeps today free, so the rotation goes on tomorrow. Skip also stores
 * which workout was skipped, so the rotation goes on with the one after it. They never overwrite a choice blindly:
 * a new row is inserted (a clash is 409 busy), or the existing Match or Train row is changed in
 * place. If storing the skip fails, the row is put back the way it was. Only a row this request
 * created is deleted.
 */
export async function chooseToday(userId: string, choice: Exclude<DayChoice, "own">): Promise<{ choice: DayChoice; date: string }> {
  const ctx = await loadTodayContext(userId);
  if (ctx.hevyError !== null) throw ctx.hevyError;
  if (!ctx.training) {
    throw new WriteError(400, "rest_day", "Today is a rest day, so there is nothing to choose.");
  }
  if (ctx.logged) {
    throw new WriteError(409, "already_logged", "Today's workout is already in Hevy.");
  }
  const db = getDb();

  if (choice === "match" || choice === "train") {
    if (isRestChoice(ctx.stored)) {
      throw new WriteError(409, "undo_first", UNDO_FIRST_MESSAGE);
    }
    const { error } = await db
      .from("day_choices")
      .upsert({ user_id: userId, date: ctx.today, choice }, { onConflict: "user_id,date" });
    if (error) {
      throw new WriteError(500, "server_error", SAVE_MESSAGE);
    }
    await pruneOldChoices(userId, ctx.today);
    return { choice, date: ctx.today };
  }

  // A workout someone added to a rest day goes away with Undo, and with fixed days tomorrow has to be free.
  if (!ctx.panel || ctx.own || (choice === "move" && !ctx.canMove)) {
    throw new WriteError(409, "not_available", NOT_AVAILABLE_MESSAGE);
  }
  if (isRestChoice(ctx.stored)) {
    throw new WriteError(409, "undo_first", UNDO_FIRST_MESSAGE);
  }
  // Insert a new row, or change the existing Match or Train row in place (same id, checked by its old value).
  let choiceId: string;
  if (ctx.stored === null) {
    const { data: row, error } = await db
      .from("day_choices")
      .insert({ user_id: userId, date: ctx.today, choice })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") throw new WriteError(409, "busy", BUSY_MESSAGE);
      throw new WriteError(500, "server_error", SAVE_MESSAGE);
    }
    choiceId = String(row.id);
  } else {
    const { data: row, error } = await db
      .from("day_choices")
      .update({ choice })
      .eq("user_id", userId)
      .eq("date", ctx.today)
      .eq("choice", ctx.stored)
      .select("id")
      .maybeSingle();
    if (error) {
      throw new WriteError(500, "server_error", SAVE_MESSAGE);
    }
    if (!row) throw new WriteError(409, "busy", BUSY_MESSAGE);
    choiceId = String(row.id);
  }

  if (choice === "move") {
    await pruneOldChoices(userId, ctx.today);
    return { choice, date: ctx.today };
  }
  const { error: overrideError } = await db.from("schedule_overrides").insert({
    user_id: userId,
    date: ctx.today,
    routine_id: ctx.plan.routineId,
    routine_title: ctx.plan.title,
    choice_id: choiceId,
  });
  if (overrideError) {
    // Put the choice back the way it was: remove the row this request made, or restore the Match or Train it replaced.
    if (ctx.stored === null) {
      await db.from("day_choices").delete().eq("id", choiceId).eq("user_id", userId);
    } else {
      await db.from("day_choices").update({ choice: ctx.stored }).eq("id", choiceId).eq("user_id", userId);
    }
    throw new WriteError(500, "server_error", SAVE_MESSAGE);
  }
  await pruneOldChoices(userId, ctx.today);
  return { choice, date: ctx.today };
}

/** Train on a rest day after all: today gets a workout of the plan, only for today. */
export async function trainAnyway(userId: string, routineId: string): Promise<{ choice: DayChoice; date: string }> {
  const ctx = await loadTodayContext(userId);
  if (ctx.hevyError !== null) throw ctx.hevyError;
  if (ctx.logged) throw new WriteError(409, "already_logged", "Today's workout is already in Hevy.");
  if (isRestChoice(ctx.stored)) throw new WriteError(409, "undo_first", UNDO_FIRST_MESSAGE);
  if (ctx.training) throw new WriteError(409, "not_rest_day", "Today already has a workout.");
  const workout = workoutsOf(ctx.slots).find((candidate) => candidate.routineId === routineId);
  if (workout === undefined) throw new WriteError(400, "unknown_routine", "That workout is not in your plan.");

  const db = getDb();
  // A choice left from before the plan changed is replaced, together with what hung on it.
  await db.from("day_choices").delete().eq("user_id", userId).eq("date", ctx.today);
  const { data: row, error } = await db
    .from("day_choices")
    .insert({ user_id: userId, date: ctx.today, choice: "own" })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") throw new WriteError(409, "busy", BUSY_MESSAGE);
    throw new WriteError(500, "server_error", SAVE_MESSAGE);
  }
  const { error: overrideError } = await db.from("schedule_overrides").insert({
    user_id: userId,
    date: ctx.today,
    routine_id: workout.routineId,
    routine_title: workout.title,
    choice_id: String(row.id),
  });
  if (overrideError) {
    await db.from("day_choices").delete().eq("id", String(row.id)).eq("user_id", userId);
    throw new WriteError(500, "server_error", SAVE_MESSAGE);
  }
  await pruneOldChoices(userId, ctx.today);
  return { choice: "own", date: ctx.today };
}

/** Deletes choices older than the retention window; their overrides go with them (cascade). Best effort. */
async function pruneOldChoices(userId: string, today: string): Promise<void> {
  await getDb().from("day_choices").delete().eq("user_id", userId).lt("date", addDays(today, -RETENTION_DAYS));
}

/** Removes today's choice. Its overrides go with it (cascade). Only today's choice can be removed. */
export async function undoToday(userId: string): Promise<{ status: "undone" }> {
  const timezone = await loadTimezone(userId);
  const { localDate } = await readClock(timezone);
  const { error } = await getDb().from("day_choices").delete().eq("user_id", userId).eq("date", localDate);
  if (error) {
    throw new WriteError(500, "server_error", "Could not undo the change. Try again.");
  }
  return { status: "undone" };
}

/** Saves or clears (null) the manual rating of one night. Only the last three days can be rated. */
export async function saveSleepRating(userId: string, date: string, rating: Rating | null): Promise<void> {
  const timezone = await loadTimezone(userId);
  const { localDate: today } = await readClock(timezone);
  if (!isRealDate(date) || !isInDateWindow(date, today) || date > today || date < addDays(today, -2)) {
    throw new WriteError(400, "invalid_date", "You can only rate the last three nights.");
  }
  const db = getDb();
  if (rating === null) {
    const { error } = await db.from("sleep_ratings").delete().eq("user_id", userId).eq("date", date);
    if (error) throw new WriteError(500, "server_error", "Could not save the rating. Try again.");
    return;
  }
  const { error } = await db
    .from("sleep_ratings")
    .upsert(
      { user_id: userId, date, rating, updated_at: new Date().toISOString() },
      { onConflict: "user_id,date" },
    );
  if (error) throw new WriteError(500, "server_error", "Could not save the rating. Try again.");
}
