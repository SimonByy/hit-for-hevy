import { createHash, randomBytes } from "node:crypto";
import { isValidTimeZone, localDateString } from "@/lib/dates";
import { addDays } from "@/lib/schedule";
import { formatSleep, mergeSleepSegments } from "@/lib/recovery";

/**
 * Largest accepted body for POST /api/health. Life Dashboard sends up to a few MB when every data type
 * is on; Vercel itself stops at 4.5 MB.
 */
export const HEALTH_BODY_LIMIT_BYTES = 4 * 1024 * 1024;
/** Rate limit per token: at most this many requests per window. */
export const RATE_LIMIT_COUNT = 30;
export const RATE_WINDOW_MS = 10 * 60_000;
/** Stored samples older than this many days are deleted. */
export const RETENTION_DAYS = 60;

export const HEALTH_SOURCE_CONNECT = "health_connect";
/** Life Dashboard Companion for iPhone posts the same shape from Apple Health. Kept as its own source (own baseline). */
export const HEALTH_SOURCE_IOS_APP = "healthkit_ios";

export type HealthPayload = {
  date: string;
  source: string;
  sleepMinutes: number | null;
  hrvMs: number | null;
  restingHr: number | null;
};

export type HealthErrorCode = "invalid_body" | "invalid_date" | "invalid_source" | "invalid_value" | "no_data";

/**
 * ignored: a valid Life Dashboard payload without anything for a recent night (only steps, an old night
 * from a backfill). Accepted, because the app would offer a refused payload again for a week.
 */
export type HealthParse = HealthPayload | { test: true } | { ignored: true } | { error: HealthErrorCode };

/** Stage names from Health Connect that count as asleep. "awake" and anything else do not. */
const SLEEP_STAGES = new Set(["sleeping", "light", "deep", "rem"]);

const SOURCE_PATTERN = /^[a-z0-9_ -]{1,40}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;
const BEARER_PATTERN = /^Bearer ([A-Za-z0-9_-]{16,200})$/i;

type Dict = Record<string, unknown>;

function isRecord(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True for YYYY-MM-DD that names a real calendar day. */
export function isRealDate(date: string): boolean {
  if (!DATE_PATTERN.test(date)) return false;
  return new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}

/** Accepted window for a night: two days back to one day ahead of today (user's time zone). */
export function isInDateWindow(date: string, today: string): boolean {
  return date >= addDays(today, -2) && date <= addDays(today, 1);
}

/** Number field from JSON: a number, a numeric string, or null/undefined/"" (missing). Fails on anything else. */
function numberField(value: unknown): { ok: true; value: number | null } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value === "number") {
    return Number.isFinite(value) ? { ok: true, value } : { ok: false };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return { ok: true, value: null };
    if (!NUMBER_PATTERN.test(trimmed)) return { ok: false };
    return { ok: true, value: Number(trimmed) };
  }
  return { ok: false };
}

const segmentSchemaCheck = (value: unknown): value is { start: string; end: string; value?: unknown }[] =>
  Array.isArray(value) &&
  value.every((item) => isRecord(item) && typeof item.start === "string" && typeof item.end === "string");

/**
 * Parses the Shortcut's sleep_segments text. Some Shortcuts (also ones Apple Intelligence builds) type
 * "{{" and "}}" around each segment, which isn't JSON; segment values never contain braces, so doubled
 * braces are folded to single ones before a second try.
 */
export function parseSegmentsText(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    try {
      return JSON.parse(text.replace(/\{\{/g, "{").replace(/\}\}/g, "}"));
    } catch {
      return null;
    }
  }
}

/** Sleep values that are not sleep (English and Dutch iPhone labels). Real stages and unknown text count. */
const NOT_ASLEEP = /^\s*(in\s*bed|inbed|awake|wakker|in_bed)\s*$/i;
export function isAsleepValue(value: unknown): boolean {
  return !(typeof value === "string" && NOT_ASLEEP.test(value));
}

/**
 * Segments that end this long before the last one still belong to the same night. Earlier ones are
 * other nights: a Shortcut may send a week of sleep (for example "start date in the last 7 days").
 */
const SAME_NIGHT_MS = 18 * 60 * 60 * 1000;

/** The calendar date of a segment's end where the phone was: its own UTC offset wins over the user's zone. */
function localEndDate(end: string, tz: string): string {
  return /^\d{4}-\d{2}-\d{2}T.*[+-]\d{2}:?\d{2}$/.test(end) ? end.slice(0, 10) : localDateString(new Date(end), tz);
}

/**
 * Sleep minutes of the last night in the segments: the union of its intervals. Null when there are
 * none, "stale" when that night did not end on `date` (the watch has not synced last night yet).
 */
function segmentMinutes(
  segments: { start: string; end: string; value?: unknown }[],
  date: string,
  tz: string,
): number | null | "invalid" | "stale" {
  segments = segments.filter((s) => isAsleepValue(s.value));
  if (segments.length === 0) return null;
  const usable = segments.filter((s) => {
    const start = Date.parse(s.start);
    const end = Date.parse(s.end);
    return Number.isFinite(start) && Number.isFinite(end) && end > start;
  });
  if (usable.length === 0) return "invalid";
  const last = usable.reduce((a, b) => (Date.parse(b.end) > Date.parse(a.end) ? b : a));
  if (localEndDate(last.end, tz) !== date) return "stale";
  const lastEnd = Date.parse(last.end);
  return mergeSleepSegments(usable.filter((s) => Date.parse(s.end) > lastEnd - SAME_NIGHT_MS));
}

/** Intermediate result before validation: raw numbers, date not yet checked. */
type Draft = { date: string | null; source: string; sleep: number | null; hrv: number | null; rhr: number | null };
type DraftResult = Draft | { error: HealthErrorCode };

/** Spec shape and the Shortcut shape (numbers as strings, sleep_segments as array or JSON string). */
function parseFlat(body: Dict, tz: string): DraftResult {
  if (typeof body.date !== "string") return { error: "invalid_date" };
  if (typeof body.source !== "string") return { error: "invalid_source" };

  const sleep = numberField(body.sleep_minutes);
  const hrv = numberField(body.hrv_ms);
  const rhr = numberField(body.resting_hr);
  if (!sleep.ok || !hrv.ok || !rhr.ok) return { error: "invalid_value" };

  let sleepMinutes = sleep.value;
  let restingHr = rhr.value;
  let segments: unknown = body.sleep_segments;
  if (typeof segments === "string") {
    if (segments.trim() === "") {
      segments = undefined;
    } else {
      const parsed = parseSegmentsText(segments);
      if (parsed === null) return { error: "invalid_body" };
      segments = parsed;
    }
  }
  if (segments !== undefined && segments !== null) {
    if (!segmentSchemaCheck(segments)) return { error: "invalid_body" };
    const fromSegments = segmentMinutes(segments, body.date, tz);
    if (fromSegments === "invalid") return { error: "invalid_value" };
    // Segments exist: they win over any sleep_minutes sent alongside.
    if (fromSegments === "stale") {
      // An older night must not count as this one. The resting heart rate comes without a date and is
      // from the same watch, so it is most likely just as old.
      sleepMinutes = null;
      restingHr = null;
    } else if (fromSegments !== null) {
      sleepMinutes = fromSegments;
    }
  }

  return {
    date: body.date,
    source: body.source,
    sleep: sleepMinutes,
    hrv: hrv.value,
    rhr: restingHr,
  };
}


function timeOf(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Sessions that end before this local hour count as the night. Later ones are naps (item 2). */
const NIGHT_END_BEFORE_HOUR = 14;

/** Local hour (0..23) of an instant in the given time zone. */
function localHour(ms: number, tz: string): number {
  const part = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms))
    .find((p) => p.type === "hour")?.value;
  return Number(part);
}

/** A longer session is a broken record: its duration is not used. */
const SESSION_MAX_SECONDS = 48 * 60 * 60;
/** A session shorter than this that starts at or after NAP_FROM_HOUR is a nap, never the night. */
const NAP_MAX_SECONDS = 3 * 60 * 60;
const NAP_FROM_HOUR = 9;
/** Sleep that goes on within this time after waking up still belongs to the same night. */
const SPLIT_NIGHT_GAP_MS = 3 * 60 * 60 * 1000;

type HcSession = { end: number; start: number | null; duration: number; session: Dict };

/**
 * The night: the session with the most sleep that ends before 14:00 on its local date; if none does,
 * the one with the most sleep overall. Time in bed only breaks ties: a phone can log a long "in bed"
 * next to the watch's real night. The other parts of a split night come after it; a session that
 * overlaps it is another device's copy and is left out. Empty when there is no night.
 */
function nightSessions(sessions: Dict[], tz: string): HcSession[] {
  const candidates: HcSession[] = [];
  for (const session of sessions) {
    const end = timeOf(session.session_end_time);
    if (end === null) continue;
    const given = finiteNumber(session.duration_seconds);
    const seconds = given !== null && given >= 0 && given <= SESSION_MAX_SECONDS ? given : null;
    if (seconds !== null && seconds < NAP_MAX_SECONDS && localHour(end - seconds * 1000, tz) >= NAP_FROM_HOUR) {
      const sameDay = localDateString(new Date(end - seconds * 1000), tz) === localDateString(new Date(end), tz);
      if (sameDay) continue;
    }
    candidates.push({
      end,
      start: seconds === null ? null : end - seconds * 1000,
      duration: seconds ?? 0,
      session,
    });
  }
  const night = candidates.filter((c) => localHour(c.end, tz) < NIGHT_END_BEFORE_HOUR);
  const pool = night.length > 0 ? night : candidates;
  let best: HcSession | null = null;
  for (const candidate of pool) {
    if (best === null) {
      best = candidate;
      continue;
    }
    const slept = (sessionSleepMinutes(candidate.session) ?? 0) - (sessionSleepMinutes(best.session) ?? 0);
    if (slept > 0 || (slept === 0 && candidate.duration > best.duration)) best = candidate;
  }
  if (best === null) return [];

  const parts = [best];
  for (let grew = true; grew; ) {
    grew = false;
    for (const candidate of pool) {
      const { start, end } = candidate;
      if (start === null || parts.includes(candidate)) continue;
      const spans = parts.filter((part): part is HcSession & { start: number } => part.start !== null);
      const overlaps = spans.some((part) => start < part.end && end > part.start);
      const near = spans.some((part) => Math.max(start - part.end, part.start - end) <= SPLIT_NIGHT_GAP_MS);
      if (overlaps || !near) continue;
      parts.push(candidate);
      grew = true;
    }
  }
  return parts;
}

/**
 * Sleep minutes of one session. No stages: the duration. Stages: the union of the sleep stages
 * only; a session with stages but none of them asleep gives null (never 0).
 */
function sessionSleepMinutes(session: Dict): number | null {
  const stages = Array.isArray(session.stages) ? session.stages.filter(isRecord) : [];
  if (stages.length === 0) {
    const duration = finiteNumber(session.duration_seconds);
    return duration === null ? null : Math.round(duration / 60);
  }
  const asleep: { start: string; end: string }[] = [];
  for (const stage of stages) {
    const start = timeOf(stage.start_time);
    const end = timeOf(stage.end_time);
    if (typeof stage.stage === "string" && SLEEP_STAGES.has(stage.stage.toLowerCase()) && start !== null && end !== null) {
      asleep.push({ start: new Date(start).toISOString(), end: new Date(end).toISOString() });
    }
  }
  if (asleep.length === 0) return null;
  const minutes = mergeSleepSegments(asleep);
  return minutes > 0 ? minutes : null;
}

/**
 * Life Dashboard Companion webhook shape (Health Connect and the iPhone app). Its first sync holds 7 days,
 * so the night is the one of the most recent date; later syncs hold only what is new. Without sleep, only a
 * resting heart rate is kept: it is one value per day and may arrive on its own. Daytime HRV never counts.
 */
function parseHealthConnect(body: Dict, tz: string, today: string): DraftResult {
  const sessions = Array.isArray(body.sleep) ? body.sleep.filter(isRecord) : [];
  const hrvItems = Array.isArray(body.heart_rate_variability) ? body.heart_rate_variability.filter(isRecord) : [];
  const rhrItems = Array.isArray(body.resting_heart_rate) ? body.resting_heart_rate.filter(isRecord) : [];

  const endDate = (session: Dict): string | null => {
    const end = timeOf(session.session_end_time);
    return end === null ? null : localDateString(new Date(end), tz);
  };
  const lastDate = sessions.reduce<string | null>((last, session) => {
    const date = endDate(session);
    return date !== null && (last === null || date > last) ? date : last;
  }, null);
  // An old night (a backfill, a watch that stopped syncing) must not hide today's resting heart rate.
  const recent = lastDate !== null && isInDateWindow(lastDate, today);
  const night = recent
    ? nightSessions(
        sessions.filter((session) => endDate(session) === lastDate),
        tz,
      )
    : [];
  const rhrTimes = rhrItems.map((item) => timeOf(item.time)).filter((time): time is number => time !== null);
  if (night.length === 0 && rhrTimes.length === 0) return { error: "no_data" };
  const date = localDateString(new Date(night[0]?.end ?? rhrTimes.reduce((a, b) => Math.max(a, b))), tz);
  const slept = night.map((part) => sessionSleepMinutes(part.session)).filter((minutes) => minutes !== null);
  const sleep = slept.length === 0 ? null : slept.reduce((sum, minutes) => sum + minutes, 0);

  // HRV: average of the samples inside the night only.
  const hrvInWindow = hrvItems
    .map((item) => ({ time: timeOf(item.time), value: finiteNumber(item.heart_rate_variability_millis) }))
    .filter((item): item is { time: number; value: number } => item.time !== null && item.value !== null)
    .filter((item) => night.some((part) => part.start !== null && item.time >= part.start && item.time <= part.end));
  const hrv = mean(hrvInWindow.map((item) => item.value));

  // Resting heart rate: the latest bpm on the chosen local date.
  const rhrOnDate = rhrItems
    .map((item) => ({ time: timeOf(item.time), bpm: finiteNumber(item.bpm) }))
    .filter((item): item is { time: number; bpm: number } => item.time !== null && item.bpm !== null)
    .filter((item) => localDateString(new Date(item.time), tz) === date)
    .sort((a, b) => b.time - a.time);
  const rhr = rhrOnDate.length > 0 ? rhrOnDate[0].bpm : null;

  return { date, source: body.source === HEALTH_SOURCE_IOS_APP ? HEALTH_SOURCE_IOS_APP : HEALTH_SOURCE_CONNECT, sleep, hrv, rhr };
}

/** True for the Life Dashboard apps, which send each day in parts. */
export function sendsInParts(source: string): boolean {
  return source === HEALTH_SOURCE_CONNECT || source === HEALTH_SOURCE_IOS_APP;
}

/**
 * Merges a new payload into the stored values of the same night: a null field keeps the stored value.
 * With inParts, a shorter sleep than the stored one is a nap later that day: the night stays.
 */
export function mergeHealthValues(
  stored: Pick<HealthPayload, "sleepMinutes" | "hrvMs" | "restingHr"> | null,
  incoming: Pick<HealthPayload, "sleepMinutes" | "hrvMs" | "restingHr">,
  inParts = false,
): Pick<HealthPayload, "sleepMinutes" | "hrvMs" | "restingHr"> {
  const stays = stored?.sleepMinutes ?? null;
  if (inParts && stays !== null && incoming.sleepMinutes !== null && incoming.sleepMinutes < stays) {
    return { sleepMinutes: stays, hrvMs: stored?.hrvMs ?? null, restingHr: incoming.restingHr ?? stored?.restingHr ?? null };
  }
  return {
    sleepMinutes: incoming.sleepMinutes ?? stored?.sleepMinutes ?? null,
    hrvMs: incoming.hrvMs ?? stored?.hrvMs ?? null,
    restingHr: incoming.restingHr ?? stored?.restingHr ?? null,
  };
}

/**
 * Parses and validates one webhook body. Returns the normalized payload, { test: true } for a
 * connection test ping, or { error }. Never logs or returns the body.
 */
export function parseHealthPayload(body: unknown, userTimeZone: string, now: Date = new Date()): HealthParse {
  if (!isRecord(body)) return { error: "invalid_body" };
  if (body.test === true) return { test: true };
  // Life Dashboard's other section, when the user leaves it on.
  if (body.source === "screen_time") return { ignored: true };

  const userTz = isValidTimeZone(userTimeZone) ? userTimeZone : "UTC";
  const isConnect =
    body.source === HEALTH_SOURCE_CONNECT ||
    body.source === HEALTH_SOURCE_IOS_APP ||
    (body.date === undefined &&
      (Array.isArray(body.sleep) || Array.isArray(body.heart_rate_variability) || Array.isArray(body.resting_heart_rate)));
  // Health Connect sends its own time zone; it wins over the user's for that payload.
  const tz =
    isConnect && typeof body.timezone === "string" && isValidTimeZone(body.timezone) ? body.timezone : userTz;
  const today = localDateString(now, tz);

  const draft = isConnect ? parseHealthConnect(body, tz, today) : parseFlat(body, tz);
  if ("error" in draft) return isConnect && draft.error === "no_data" ? { ignored: true } : { error: draft.error };

  if (draft.date === null || !isRealDate(draft.date) || !isInDateWindow(draft.date, today)) {
    return isConnect ? { ignored: true } : { error: "invalid_date" };
  }
  if (!SOURCE_PATTERN.test(draft.source)) return { error: "invalid_source" };

  let sleepMinutes: number | null = null;
  if (draft.sleep !== null) {
    sleepMinutes = Math.round(draft.sleep);
    if (sleepMinutes < 0 || sleepMinutes > 1440) return { error: "invalid_value" };
  }
  let hrvMs: number | null = null;
  if (draft.hrv !== null) {
    hrvMs = Math.round(draft.hrv * 10) / 10;
    if (hrvMs < 1 || hrvMs > 500) return { error: "invalid_value" };
  }
  let restingHr: number | null = null;
  if (draft.rhr !== null) {
    restingHr = Math.round(draft.rhr);
    if (restingHr < 20 || restingHr > 250) return { error: "invalid_value" };
  }

  if (sleepMinutes === null && hrvMs === null && restingHr === null) {
    return isConnect ? { ignored: true } : { error: "no_data" };
  }
  return { date: draft.date, source: draft.source, sleepMinutes, hrvMs, restingHr };
}

/** The token from "Authorization: Bearer <token>", or null. Query parameters are never read. */
export function parseBearer(header: string | null): string | null {
  if (header === null) return null;
  const match = BEARER_PATTERN.exec(header.trim());
  return match ? match[1] : null;
}

/** SHA-256 hex of a token. Only this hash is stored. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** A new random token: 32 bytes, base64url. Shown to the user once. */
/** Prefix so a Shortcut can recognise a HIT token on the clipboard (and never mistake other text for one). */
export const HEALTH_TOKEN_PREFIX = "hit_";

export function newHealthToken(): string {
  return HEALTH_TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

/**
 * One step of the fixed 10-minute window. Returns whether this request may pass, and the window to store.
 */
export function rateLimitStep(
  windowStart: string | null,
  count: number,
  nowMs: number,
): { allowed: boolean; windowStart: string; count: number } {
  const startMs = windowStart === null ? Number.NaN : Date.parse(windowStart);
  if (!Number.isFinite(startMs) || nowMs - startMs > RATE_WINDOW_MS) {
    return { allowed: true, windowStart: new Date(nowMs).toISOString(), count: 1 };
  }
  const start = new Date(startMs).toISOString();
  if (count >= RATE_LIMIT_COUNT) return { allowed: false, windowStart: start, count };
  return { allowed: true, windowStart: start, count: count + 1 };
}

/** "today 08:41", "yesterday 07:55" or "Dec 14 07:55", in the user's time zone, 24 h. */
export function formatLastReceived(received: Date, timeZone: string, now: Date): string {
  const today = localDateString(now, timeZone);
  const day = localDateString(received, timeZone);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(received);
  if (day === today) return `today ${time}`;
  if (day === addDays(today, -1)) return `yesterday ${time}`;
  const label = new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(received);
  return `${label} ${time}`;
}

/** The metrics that are present, as short texts: "7 h 12 min", "HRV 58 ms", "Resting HR 52". */
export function healthTexts(sample: { sleep_minutes: number | null; hrv_ms: number | null; resting_hr: number | null }): string[] {
  const texts: string[] = [];
  if (sample.sleep_minutes !== null) texts.push(formatSleep(sample.sleep_minutes));
  if (sample.hrv_ms !== null) texts.push(`HRV ${Math.round(sample.hrv_ms)} ms`);
  if (sample.resting_hr !== null) texts.push(`Resting HR ${Math.round(sample.resting_hr)}`);
  return texts;
}
