import { createHash, randomBytes } from "node:crypto";
import { isValidTimeZone, localDateString } from "@/lib/dates";
import { addDays } from "@/lib/schedule";
import { formatSleep, mergeSleepSegments } from "@/lib/recovery";

/** Largest accepted body for POST /api/health. */
export const HEALTH_BODY_LIMIT_BYTES = 256 * 1024;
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

export type HealthParse = HealthPayload | { test: true } | { error: HealthErrorCode };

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

type HcSession = { end: number; start: number | null; duration: number; session: Dict };

/**
 * The night: the longest session that ends before 14:00 on its local date; if none does, the
 * longest session overall. Null when there is no session with an end time.
 */
function chooseSession(sessions: Dict[], tz: string): HcSession | null {
  const candidates: HcSession[] = [];
  for (const session of sessions) {
    const end = timeOf(session.session_end_time);
    if (end === null) continue;
    const seconds = finiteNumber(session.duration_seconds);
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
    if (best === null || candidate.duration > best.duration) best = candidate;
  }
  return best;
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
 * Life Dashboard Companion (Health Connect) webhook shape. Only the keys listed in lib/health.ts are used.
 * No sleep session means no night: daytime HRV or heart rate never stand in for it (no_data).
 */
function parseHealthConnect(body: Dict, tz: string): DraftResult {
  const sessions = Array.isArray(body.sleep) ? body.sleep.filter(isRecord) : [];
  const hrvItems = Array.isArray(body.heart_rate_variability) ? body.heart_rate_variability.filter(isRecord) : [];
  const rhrItems = Array.isArray(body.resting_heart_rate) ? body.resting_heart_rate.filter(isRecord) : [];

  const night = chooseSession(sessions, tz);
  if (night === null) return { error: "no_data" };
  const date = localDateString(new Date(night.end), tz);
  const sleep = sessionSleepMinutes(night.session);

  // HRV: average of the samples inside the chosen session window only.
  const hrvInWindow = hrvItems
    .map((item) => ({ time: timeOf(item.time), value: finiteNumber(item.heart_rate_variability_millis) }))
    .filter((item): item is { time: number; value: number } => item.time !== null && item.value !== null)
    .filter((item) => night.start !== null && item.time >= night.start && item.time <= night.end);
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

/** Merges a new payload into the stored values of the same night: a null field keeps the stored value. */
export function mergeHealthValues(
  stored: Pick<HealthPayload, "sleepMinutes" | "hrvMs" | "restingHr"> | null,
  incoming: Pick<HealthPayload, "sleepMinutes" | "hrvMs" | "restingHr">,
): Pick<HealthPayload, "sleepMinutes" | "hrvMs" | "restingHr"> {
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

  const draft = isConnect ? parseHealthConnect(body, tz) : parseFlat(body, tz);
  if ("error" in draft) return { error: draft.error };

  if (draft.date === null || !isRealDate(draft.date) || !isInDateWindow(draft.date, today)) {
    return { error: "invalid_date" };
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

  if (sleepMinutes === null && hrvMs === null && restingHr === null) return { error: "no_data" };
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
