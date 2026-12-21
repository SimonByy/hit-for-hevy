import "server-only";
import { getDb } from "@/lib/db";
import { mapHevyError, jsonError } from "@/lib/api";
import { hevyFetch } from "@/lib/hevy/client";
import { HevyApiError } from "@/lib/hevy/errors";
import { applySetEdits, type SetEdit } from "@/lib/edits";
import { DEFAULT_STYLE, isTargetLine, mergePinnedNotes } from "@/lib/notes";
import { addDays } from "@/lib/schedule";
import {
  buildPutBody,
  notesOf,
  routineShape,
  sameNotes,
  sameShape,
  type HevyRoutine,
} from "@/lib/routine";
import {
  computeRoutineTargets,
  fetchRoutine,
  loadTargetSettings,
  loadTimezone,
  readClock,
  type TargetOptions,
  type TargetSettings,
} from "@/lib/targets-server";

const VERIFY_FAILED_MESSAGE = "Hevy changed more than the notes, so we put your routine back.";
const RESTORE_FAILED_MESSAGE = "Hevy changed more than the notes, and we could not put your routine back. Check the routine in Hevy.";
const UNDO_EXPIRED_MESSAGE = "Undo is only possible on the same day.";

/** An error with the HTTP status and code the API route should answer with. */
export class WriteError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "WriteError";
    this.status = status;
    this.code = code;
  }
}

const KEEP_EDITS_DAYS = 14;
const MAX_STYLES_USED = 200;

export type ApplyResult = { status: "unchanged"; backupId: string | null } | { status: "written"; backupId: string };
export type UndoResult = { status: "undone" };

/** Notes of one exercise as stored in a backup. */
export type BackupNote = { index: number; exercise_template_id: string; pinned_notes: string[] };

/** Maps any error from the write path to a JSON response. */
export function writeErrorResponse(error: unknown): Response {
  if (error instanceof WriteError) {
    return jsonError(error.status, error.code, error.message);
  }
  return mapHevyError(error);
}

function backupEntries(routine: HevyRoutine, notes: string[][]): BackupNote[] {
  return routine.exercises.map((ex, i) => ({
    index: ex.index,
    exercise_template_id: ex.exercise_template_id,
    pinned_notes: notes[i] ?? [],
  }));
}

async function putRoutine(userId: string, routineId: string, routine: HevyRoutine, notes: string[][]): Promise<void> {
  await hevyFetch<unknown>(userId, `/v1/routines/${encodeURIComponent(routineId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildPutBody(routine, notes)),
  });
}

/**
 * Puts the original routine and notes back and checks that Hevy kept them.
 * Returns false when that did not work out.
 */
async function revert(userId: string, routineId: string, original: HevyRoutine, originalNotes: string[][]): Promise<boolean> {
  try {
    await putRoutine(userId, routineId, original, originalNotes);
    const restored = await fetchRoutine(userId, routineId);
    return sameShape(routineShape(restored), routineShape(original)) && sameNotes(notesOf(restored), originalNotes);
  } catch {
    return false;
  }
}

async function markBackup(userId: string, backupId: string, status: "failed"): Promise<void> {
  const { error } = await getDb().from("note_backups").update({ status }).eq("id", backupId).eq("user_id", userId);
  if (error) {
    console.error("Could not update note backup", { backupId, status });
  }
}

/**
 * Writes today's targets into the routine's notes. Keeps a backup of the notes before the write,
 * and checks the routine after the write. Returns "unchanged" when the notes already match.
 */
export async function applyTargets(
  userId: string,
  routineId: string,
  options: TargetOptions = {},
  edits: readonly SetEdit[] = [],
): Promise<ApplyResult> {
  const before = await fetchRoutine(userId, routineId);
  const settings: TargetSettings = await loadTargetSettings(userId);
  // The user's own changes on Today replace those targets before the notes are built.
  const computed = applySetEdits(await computeRoutineTargets(userId, before, settings, options), edits, settings.unit, settings.noteStyle);

  const notesBefore = notesOf(before);
  const notesAfter = computed.map((ex, i) => mergePinnedNotes(notesBefore[i] ?? [], ex.note, settings.noteStylesUsed));
  if (sameNotes(notesBefore, notesAfter)) {
    // Already in Hevy (also after a write whose verify step failed): keep Undo available.
    const latest = await lastBackupToday(userId, routineId);
    return { status: "unchanged", backupId: latest?.id ?? null };
  }

  const { localDate } = await readClock(settings.timezone);
  const db = getDb();
  // Before the write, so HIT always knows its own lines again. Only styles that were really used count: someone's
  // own "Set 1: 82 x 6" from before stays.
  if (settings.noteStyle !== DEFAULT_STYLE && !settings.noteStylesUsed.includes(settings.noteStyle)) {
    const { error } = await db
      .from("settings")
      .update({ note_styles_used: [...settings.noteStylesUsed, settings.noteStyle].slice(-MAX_STYLES_USED) })
      .eq("user_id", userId);
    if (error) throw new Error("Could not save the note style");
  }
  // Undo only works on the same day, so older notes go (D10: keep data short). The user's own changes stay as
  // long as Plan shows those days, to know which targets were hit.
  await db.from("note_backups").delete().eq("user_id", userId).lt("local_date", addDays(localDate, -KEEP_EDITS_DAYS));
  await db.from("note_backups").update({ notes_before: [], notes_after: [] }).eq("user_id", userId).lt("local_date", localDate);
  const { data: backup, error: insertError } = await db
    .from("note_backups")
    .insert({
      user_id: userId,
      routine_id: routineId,
      local_date: localDate,
      notes_before: backupEntries(before, notesBefore),
      notes_after: backupEntries(before, notesAfter),
      status: "written",
      edits,
    })
    .select("id")
    .single();
  if (insertError || !backup) {
    throw new Error("Could not save the note backup");
  }
  const backupId = String(backup.id);

  try {
    await putRoutine(userId, routineId, before, notesAfter);
  } catch (error) {
    // Hevy answered with an error: look whether it wrote anything. If not, the backup goes, so Today doesn't say
    // "Added". Without an answer (504) it can still be written later: the backup stays, so Undo remains possible.
    const answered = !(error instanceof HevyApiError && error.status === 504);
    const now = answered ? await fetchRoutine(userId, routineId).catch(() => null) : null;
    if (now !== null && sameNotes(notesOf(now), notesBefore)) await markBackup(userId, backupId, "failed");
    throw error;
  }

  const after = await fetchRoutine(userId, routineId);
  const intact =
    sameShape(routineShape(before), routineShape(after)) && sameNotes(notesOf(after), notesAfter);
  if (!intact) {
    const restored = await revert(userId, routineId, before, notesBefore);
    if (restored) await markBackup(userId, backupId, "failed");
    if (!restored) {
      throw new WriteError(502, "restore_failed", RESTORE_FAILED_MESSAGE);
    }
    throw new WriteError(502, "verify_failed", VERIFY_FAILED_MESSAGE);
  }
  return { status: "written", backupId };
}

/** Our target note inside a list of notes: the lines HIT wrote, or null. */
function targetNoteOf(notes: string[], used: readonly string[]): string | null {
  const lines = notes.flatMap((note) => note.split("\n")).filter((line) => isTargetLine(line, used));
  return lines.length > 0 ? lines.join("\n") : null;
}

/**
 * Notes to put back per current exercise. Exercises are matched by template id (first unused
 * occurrence), so moving an exercise in Hevy doesn't break Undo. When the user didn't touch the
 * notes since the write, the saved notes come back exactly. When they did, their text stays and
 * only our target lines go back to how they were.
 */
export function undoNotes(
  current: HevyRoutine,
  currentNotes: string[][],
  savedBefore: BackupNote[],
  savedAfter: BackupNote[],
  styles: readonly string[] = [],
): string[][] {
  const used = new Set<number>();
  return current.exercises.map((ex, i) => {
    const k = savedBefore.findIndex((e, j) => !used.has(j) && e.exercise_template_id === ex.exercise_template_id);
    const mine = currentNotes[i] ?? [];
    if (k < 0) return mergePinnedNotes(mine, null, styles);
    used.add(k);
    const before = savedBefore[k].pinned_notes;
    const after = savedAfter[k]?.pinned_notes;
    if (after && sameNotes([mine], [after])) return before;
    return mergePinnedNotes(mine, targetNoteOf(before, styles), styles);
  });
}

/**
 * Restores the notes from a backup made today. Exercises whose index or template changed keep
 * their current notes. Returns "undone" when Hevy kept the restored state.
 */
export async function undoBackup(userId: string, backupId: string): Promise<UndoResult> {
  const db = getDb();
  const timezone = await loadTimezone(userId);
  const { localDate } = await readClock(timezone);

  const { data: backup, error: readError } = await db
    .from("note_backups")
    .select("id, routine_id, local_date, notes_before, notes_after, status")
    .eq("id", backupId)
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) {
    throw new Error("Could not load the note backup");
  }
  if (backup?.status === "undone") {
    throw new WriteError(400, "undo_expired", "This change was already undone.");
  }
  if (!backup || backup.status !== "written" || backup.local_date !== localDate) {
    throw new WriteError(400, "undo_expired", UNDO_EXPIRED_MESSAGE);
  }

  const routineId = String(backup.routine_id);
  // Only the latest change can be undone; undoing an older one would mix states.
  const latest = await lastBackupToday(userId, routineId);
  if (!latest || latest.id !== backupId) {
    throw new WriteError(409, "undo_stale", "Only the latest change can be undone.");
  }
  const savedBefore = (backup.notes_before ?? []) as BackupNote[];
  const savedAfter = (backup.notes_after ?? []) as BackupNote[];
  const current = await fetchRoutine(userId, routineId);
  const currentNotes = notesOf(current);
  const intended = undoNotes(current, currentNotes, savedBefore, savedAfter, (await loadTargetSettings(userId)).noteStylesUsed);

  if (!sameNotes(currentNotes, intended)) {
    await putRoutine(userId, routineId, current, intended);
    const after = await fetchRoutine(userId, routineId);
    const intact =
      sameShape(routineShape(current), routineShape(after)) && sameNotes(notesOf(after), intended);
    if (!intact) {
      const restored = await revert(userId, routineId, current, currentNotes);
      if (!restored) {
        throw new WriteError(502, "restore_failed", RESTORE_FAILED_MESSAGE);
      }
      throw new WriteError(502, "verify_failed", VERIFY_FAILED_MESSAGE);
    }
  }

  const { error: updateError } = await db
    .from("note_backups")
    .update({ status: "undone", undone_at: new Date().toISOString() })
    .eq("id", backupId)
    .eq("user_id", userId);
  if (updateError) {
    throw new Error("Could not mark the note backup as undone");
  }
  return { status: "undone" };
}

/** The latest backup of this routine made today that is still undoable, or null. */
export async function lastBackupToday(userId: string, routineId: string): Promise<{ id: string } | null> {
  const timezone = await loadTimezone(userId);
  const { localDate } = await readClock(timezone);
  const { data, error } = await getDb()
    .from("note_backups")
    .select("id")
    .eq("user_id", userId)
    .eq("routine_id", routineId)
    .eq("local_date", localDate)
    .eq("status", "written")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new Error("Could not load the note backups");
  }
  return data ? { id: String(data.id) } : null;
}
