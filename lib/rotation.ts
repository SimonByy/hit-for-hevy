import { localDateString } from "@/lib/dates";
import { addDays } from "@/lib/schedule";

/**
 * The plan is a rotation: an ordered list of workouts (and optional rest days) that repeats. It is not
 * tied to weekdays. What comes next follows from the last workout that was really logged.
 */

/** One step of the rotation. routineId null = a rest day. */
export type Slot = { routineId: string | null; title: string };

/** The plan of one calendar date. routineId null = no training. */
export type DayPlan = { date: string; routineId: string | null; title: string | null };

/** A finished step: a logged workout, or one that was skipped on purpose. */
export type Done = { date: string; routineId: string; title: string; skipped: boolean };

export const MAX_SLOTS = 14;
/** How many days ahead the rotation is worked out. */
export const FORECAST_DAYS = 21;

const REST = { routineId: null, title: null };
const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The workout of the rotation that a logged workout belongs to: by routine, otherwise by name. */
export function matchRoutine(
  workout: { title: string; routine_id?: string | null },
  slots: readonly Slot[],
): { routineId: string; title: string } | null {
  const training = slots.filter((slot): slot is { routineId: string; title: string } => slot.routineId !== null);
  return training.find((slot) => slot.routineId === workout.routine_id) ?? training.find((slot) => sameTitle(slot.title, workout.title)) ?? null;
}

/**
 * Everything that moved the rotation on, oldest first. Workouts outside the rotation don't count. A skip
 * comes before a workout logged on the same day, so training after all wins.
 */
export function finishedSteps(
  workouts: readonly { title: string; start_time: string; routine_id?: string | null }[],
  skips: readonly { date: string; routineId: string; title: string }[],
  slots: readonly Slot[],
  timeZone: string,
  today: string,
): Done[] {
  const logged = workouts
    .filter((workout) => !Number.isNaN(Date.parse(workout.start_time)))
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
    .flatMap((workout): Done[] => {
      const match = matchRoutine(workout, slots);
      return match === null ? [] : [{ ...match, date: localDateString(new Date(workout.start_time), timeZone), skipped: false }];
    });
  const skipped = skips
    .filter((skip) => slots.some((slot) => slot.routineId === skip.routineId))
    // Skipped, but trained that same day after all.
    .filter((skip) => !logged.some((done) => done.date === skip.date))
    .map((skip): Done => ({ ...skip, skipped: true }));
  return [...skipped, ...logged].filter((done) => done.date <= today).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Index of the last finished step in the rotation. When a workout is in it more than once, the place whose
 * earlier workouts fit best with what was done before. Null when nothing of the rotation was done yet.
 */
export function lastPosition(slots: readonly Slot[], done: readonly Done[]): number | null {
  const training = slots.flatMap((slot, index) => (slot.routineId === null ? [] : [{ index, routineId: slot.routineId }]));
  let best: { index: number; fit: number } | null = null;
  training.forEach(({ index }, at) => {
    let fit = 0;
    while (fit < done.length && fit < training.length * 2) {
      const expected = training[(((at - fit) % training.length) + training.length) % training.length];
      if (expected?.routineId !== done[done.length - 1 - fit]?.routineId) break;
      fit += 1;
    }
    if (fit > 0 && (best === null || fit > best.fit)) best = { index, fit };
  });
  return best === null ? null : (best as { index: number }).index;
}

/**
 * The plan from today on. Today is what was logged today, or else the next workout of the rotation. A
 * missed day moves everything along; rest days in the rotation count from the last workout.
 */
export function forecast(slots: readonly Slot[], done: readonly Done[], today: string, movedToday: boolean): Map<string, DayPlan> {
  const days = new Map<string, DayPlan>();
  const put = (date: string, plan: { routineId: string | null; title: string | null }) => days.set(date, { date, ...plan });
  const end = addDays(today, FORECAST_DAYS);
  for (let date = today; date <= end; date = addDays(date, 1)) put(date, REST);
  if (!slots.some((slot) => slot.routineId !== null)) return days;

  const last = done[done.length - 1];
  const finishedToday = last?.date === today;
  if (finishedToday && !last.skipped) put(today, { routineId: last.routineId, title: last.title });

  const position = lastPosition(slots, done);
  let index = position === null ? 0 : (position + 1) % slots.length;
  // The first day the rotation itself allows, then the first day that is still free.
  let date = last && position !== null ? addDays(last.date, 1) : today;
  while (slots[index]?.routineId === null) {
    if (position !== null) date = addDays(date, 1);
    index = (index + 1) % slots.length;
  }
  const free = finishedToday || movedToday ? addDays(today, 1) : today;
  if (date < free) date = free;

  for (; date <= end; date = addDays(date, 1)) {
    const slot = slots[index] as Slot;
    if (slot.routineId !== null) put(date, { routineId: slot.routineId, title: slot.title });
    index = (index + 1) % slots.length;
  }
  return days;
}

/** The plan of a date in the forecast. Dates outside it have none. */
export function planOn(days: ReadonlyMap<string, DayPlan>, date: string): DayPlan {
  return days.get(date) ?? { date, ...REST };
}

/** The slots without workouts that are not in the allowed set. Nothing but rest days left = empty. */
export function keepRoutines(slots: readonly Slot[], allowed: ReadonlySet<string>): Slot[] {
  const kept = slots.filter((slot) => slot.routineId === null || allowed.has(slot.routineId));
  return kept.some((slot) => slot.routineId !== null) ? kept : [];
}

/** The slots with the names the routines have in Hevy now, or null when no name changed. */
export function renameSlots(slots: readonly Slot[], routines: readonly { id: string; title: string }[]): Slot[] | null {
  const titles = new Map(routines.map((routine) => [routine.id, routine.title.trim()]));
  const next = slots.map((slot) => (slot.routineId === null ? slot : { ...slot, title: titles.get(slot.routineId) ?? slot.title }));
  return next.some((slot, i) => slot.title !== slots[i]?.title) ? next : null;
}

/** Moves one slot a place earlier (-1) or later (1). */
export function moveSlot(slots: readonly Slot[], index: number, by: -1 | 1): Slot[] {
  const next = [...slots];
  const other = index + by;
  const a = next[index];
  const b = next[other];
  if (a === undefined || b === undefined) return next;
  next[index] = b;
  next[other] = a;
  return next;
}

/** Reads the stored rotation. Anything that is not a slot is left out. */
export function parseSlots(value: unknown): Slot[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): Slot[] => {
    if (typeof item !== "object" || item === null) return [];
    const { routineId, title } = item as Record<string, unknown>;
    if (routineId !== null && typeof routineId !== "string") return [];
    return [{ routineId, title: typeof title === "string" ? title : "" }];
  });
}

/**
 * A short, unique mark per workout name for the week strip: "U" and "L" for Upper and Lower, "UA" and
 * "UB" for Upper A and Upper B, "Pus" and "Pul" for Push and Pull.
 */
export function shortMarks(titles: readonly string[]): Map<string, string> {
  const unique = [...new Set(titles.map((title) => title.trim()))];
  const letters = (title: string, n: number) => {
    const cut = [...title].slice(0, n).join("");
    return cut.charAt(0).toUpperCase() + cut.slice(1);
  };
  const initials = (title: string) =>
    title
      .split(/[\s-]+/)
      .slice(0, 3)
      .map((word) => letters(word, 1))
      .join("");
  const ways = [(t: string) => letters(t, 1), initials, (t: string) => letters(t, 2), (t: string) => letters(t, 3)];
  for (const way of ways) {
    const marks = unique.map(way);
    if (new Set(marks).size === unique.length) return new Map(unique.map((title, i) => [title, marks[i] as string]));
  }
  return new Map(unique.map((title, i) => [title, `${letters(title, 1)}${i + 1}`]));
}
