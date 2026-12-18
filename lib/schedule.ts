/** One training day of the weekly schedule. weekday is ISO (1 = Monday ... 7 = Sunday). */
export type ScheduleDay = { weekday: number; routine_id: string; routine_title: string };

/**
 * Returns the schedule with one weekday set to a routine, or cleared to rest when routine is null.
 * Days are sorted Monday first.
 */
export function setScheduleDay(
  days: readonly ScheduleDay[],
  weekday: number,
  routine: { routine_id: string; routine_title: string } | null,
): ScheduleDay[] {
  const rest = days.filter((day) => day.weekday !== weekday);
  const next = routine === null ? rest : [...rest, { weekday, ...routine }];
  return next.sort((a, b) => a.weekday - b.weekday);
}

/** Training days whose routine is not in the allowed set. */
export function daysWithoutRoutine(days: readonly ScheduleDay[], allowedRoutineIds: ReadonlySet<string>): ScheduleDay[] {
  return days.filter((day) => !allowedRoutineIds.has(day.routine_id));
}

/** Plain English list of weekday names: "Monday", "Monday and Friday", "Monday, Wednesday and Friday". */
export function joinWeekdayNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// ---- Per-date moves and skips (D14). The weekly schedule itself never changes. ----

/** The routine of one calendar date after overrides. routineId null = rest. */
export type DayPlan = { date: string; routineId: string | null; title: string | null };

/** Weekly schedule keyed by ISO weekday (1 = Monday ... 7 = Sunday). Missing weekday = rest. */
export type WeeklySchedule = Map<number, { routineId: string; title: string }>;

/** A per-date change made by one choice (Move or Skip). Overrides are applied in array order. */
export type Override = { date: string; routineId: string | null; title: string | null; choiceId: string };

export type MovePlan =
  | { ok: true; overrides: Omit<Override, "choiceId">[]; summary: string }
  | { ok: false; reason: "no_rest_day" | "rest_today" };

const SHORT_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** ISO weekday (1 = Monday ... 7 = Sunday) of a YYYY-MM-DD date, UTC math. */
export function isoWeekdayOf(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** The YYYY-MM-DD date n days after `date`, UTC math. */
export function addDays(date: string, n: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + n)).toISOString().slice(0, 10);
}

/** The routine of a date: the latest override for that date, otherwise the weekly schedule. */
export function effectiveDay(date: string, weekly: WeeklySchedule, overrides: Override[]): DayPlan {
  let override: Override | undefined;
  for (const candidate of overrides) {
    if (candidate.date === date) override = candidate;
  }
  if (override !== undefined) {
    return { date, routineId: override.routineId, title: override.title };
  }
  const slot = weekly.get(isoWeekdayOf(date));
  return slot ? { date, routineId: slot.routineId, title: slot.title } : { date, routineId: null, title: null };
}

/**
 * Move: today's workout goes to the next day. Workouts between today and the first rest day
 * (within 7 days) each shift one day later, and that rest day absorbs the last one.
 */
export function planMove(today: string, weekly: WeeklySchedule, overrides: Override[]): MovePlan {
  const days: DayPlan[] = [effectiveDay(today, weekly, overrides)];
  if (days[0].routineId === null) {
    return { ok: false, reason: "rest_today" };
  }

  let restIndex = 0;
  for (let ahead = 1; ahead <= 7 && restIndex === 0; ahead++) {
    const day = effectiveDay(addDays(today, ahead), weekly, overrides);
    days.push(day);
    if (day.routineId === null) restIndex = ahead;
  }
  if (restIndex === 0) {
    return { ok: false, reason: "no_rest_day" };
  }

  const changes: Omit<Override, "choiceId">[] = [{ date: today, routineId: null, title: null }];
  for (let j = restIndex; j >= 1; j--) {
    changes.push({ date: days[j].date, routineId: days[j - 1].routineId, title: days[j - 1].title });
  }

  const parts: string[] = [];
  for (let j = 0; j < restIndex; j++) {
    parts.push(`${(days[j].title ?? "").trim()}: ${shortName(days[j].date)} to ${shortName(days[j + 1].date)}.`);
  }
  parts.push(`Your ${shortName(days[restIndex].date)} rest day is used.`);

  return { ok: true, overrides: changes, summary: parts.join(" ") };
}

/** Skip: today becomes a rest day; nothing else moves. */
export function planSkip(
  today: string,
  weekly: WeeklySchedule,
  overrides: Override[],
): { ok: true; overrides: Omit<Override, "choiceId">[] } | { ok: false; reason: "rest_today" } {
  if (effectiveDay(today, weekly, overrides).routineId === null) {
    return { ok: false, reason: "rest_today" };
  }
  return { ok: true, overrides: [{ date: today, routineId: null, title: null }] };
}

/** Removes every override made by one choice, so that choice is undone. */
export function undoChoice(overrides: Override[], choiceId: string): Override[] {
  return overrides.filter((override) => override.choiceId !== choiceId);
}

function shortName(date: string): string {
  return SHORT_WEEKDAYS[isoWeekdayOf(date) - 1];
}
