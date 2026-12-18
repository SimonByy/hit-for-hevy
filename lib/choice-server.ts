import "server-only";
import { getDb } from "@/lib/db";
import { isRealDate, isInDateWindow, RETENTION_DAYS } from "@/lib/health";
import type { Rating } from "@/lib/recovery";
import { addDays, planMove, planSkip } from "@/lib/schedule";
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
 * rough night (the panel) and write the per-date overrides. They never overwrite a choice blindly:
 * a new row is inserted (a clash is 409 busy), or the existing Match or Train row is changed in
 * place. If the overrides fail, the row is put back the way it was. Only a row this request
 * created is deleted.
 */
export async function chooseToday(userId: string, choice: DayChoice): Promise<{ choice: DayChoice; date: string }> {
  const ctx = await loadTodayContext(userId);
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

  if (!ctx.panel) {
    throw new WriteError(409, "not_available", NOT_AVAILABLE_MESSAGE);
  }
  if (isRestChoice(ctx.stored)) {
    throw new WriteError(409, "undo_first", UNDO_FIRST_MESSAGE);
  }
  const plan = choice === "move" ? planMove(ctx.today, ctx.weekly, ctx.overrides) : planSkip(ctx.today, ctx.weekly, ctx.overrides);
  if (!plan.ok) {
    if (plan.reason === "no_rest_day") {
      throw new WriteError(400, "no_rest_day", "No rest day this week to move into.");
    }
    throw new WriteError(400, "rest_day", "Today is a rest day, so there is nothing to choose.");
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

  const { error: overrideError } = await db.from("schedule_overrides").insert(
    plan.overrides.map((override) => ({
      user_id: userId,
      date: override.date,
      routine_id: override.routineId,
      routine_title: override.title,
      choice_id: choiceId,
    })),
  );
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
