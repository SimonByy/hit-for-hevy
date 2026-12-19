import "server-only";
import { getDb } from "@/lib/db";
import {
  formatLastReceived,
  hashToken,
  healthTexts,
  mergeHealthValues,
  sendsInParts,
  newHealthToken,
  RATE_LIMIT_COUNT,
  RATE_WINDOW_MS,
  rateLimitStep,
  RETENTION_DAYS,
  type HealthPayload,
} from "@/lib/health";
import { addDays } from "@/lib/schedule";
import { loadTimezone, readClock } from "@/lib/targets-server";

export type HealthSampleView = {
  date: string;
  sleep_minutes: number | null;
  hrv_ms: number | null;
  resting_hr: number | null;
  source: string;
};

export type HealthStatus = {
  connected: boolean;
  /** Connected through the iPhone Shortcut (not only another app). */
  usesShortcut: boolean;
  lastReceivedAt: string | null;
  /** "today 08:41", "yesterday 07:55" or "Dec 14 07:55", formatted on the server in the user's zone. */
  lastReceivedLabel: string | null;
  latest: HealthSampleView | null;
  /** The metrics of `latest` that are present, as short texts ("7 h 12 min", "HRV 58 ms"). */
  texts: string[];
};

function numberOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/** Creates or replaces the token. The plain token is returned once; only its hash is stored. */
export async function connectHealth(userId: string): Promise<string> {
  const token = newHealthToken();
  const { error } = await getDb()
    .from("health_tokens")
    .upsert(
      {
        user_id: userId,
        token_hash: hashToken(token),
        consented_at: new Date().toISOString(),
        rate_window_start: null,
        rate_count: 0,
      },
      { onConflict: "user_id" },
    );
  if (error) {
    throw new Error("Could not save the Apple Health token");
  }
  return token;
}

/** New token for a connected user. Keeps the original consent. Null when not connected. */
export async function rotateHealthToken(userId: string): Promise<string | null> {
  const token = newHealthToken();
  const { data, error } = await getDb()
    .from("health_tokens")
    .update({ token_hash: hashToken(token), rate_window_start: null, rate_count: 0 })
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();
  if (error) {
    throw new Error("Could not rotate the Apple Health token");
  }
  return data ? token : null;
}

/** A fresh key for one start of the iPhone Shortcut. Leaves the key of other apps alone. Null when not connected. */
export async function newShortcutKey(userId: string): Promise<string | null> {
  const token = newHealthToken();
  const { data, error } = await getDb()
    .from("health_tokens")
    .update({ shortcut_token_hash: hashToken(token) })
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();
  if (error) {
    throw new Error("Could not create a Shortcut key");
  }
  return data ? token : null;
}

/** Deletes the token and every health sample. Sleep ratings are manual input and stay. */
export async function disconnectHealth(userId: string): Promise<void> {
  const db = getDb();
  const samples = await db.from("health_samples").delete().eq("user_id", userId);
  if (samples.error) {
    throw new Error("Could not delete the Apple Health data");
  }
  const tokens = await db.from("health_tokens").delete().eq("user_id", userId);
  if (tokens.error) {
    throw new Error("Could not delete the Apple Health token");
  }
}

/** Connection state and the newest sample, for the Apple Health screen. */
export async function loadHealthStatus(userId: string): Promise<HealthStatus> {
  const db = getDb();
  const { data: token, error: tokenError } = await db
    .from("health_tokens")
    .select("last_received_at, shortcut_token_hash")
    .eq("user_id", userId)
    .maybeSingle();
  if (tokenError) {
    throw new Error("Could not load the Apple Health status");
  }
  if (!token) {
    return { connected: false, usesShortcut: false, lastReceivedAt: null, lastReceivedLabel: null, latest: null, texts: [] };
  }

  const { data: row, error: sampleError } = await db
    .from("health_samples")
    .select("date, sleep_minutes, hrv_ms, resting_hr, source")
    .eq("user_id", userId)
    .order("date", { ascending: false })
    .order("received_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (sampleError) {
    throw new Error("Could not load the Apple Health status");
  }

  const lastReceivedAt = token.last_received_at === null ? null : String(token.last_received_at);
  let lastReceivedLabel: string | null = null;
  if (lastReceivedAt !== null) {
    const timezone = await loadTimezone(userId);
    const { now } = await readClock(timezone);
    lastReceivedLabel = formatLastReceived(new Date(lastReceivedAt), timezone, now);
  }

  const latest: HealthSampleView | null = row
    ? {
        date: String(row.date),
        sleep_minutes: numberOrNull(row.sleep_minutes),
        hrv_ms: numberOrNull(row.hrv_ms),
        resting_hr: numberOrNull(row.resting_hr),
        source: String(row.source),
      }
    : null;
  return {
    connected: true,
    usesShortcut: Boolean(token.shortcut_token_hash),
    lastReceivedAt,
    lastReceivedLabel,
    latest,
    texts: latest ? healthTexts(latest) : [],
  };
}

/** The token row for a hashed token, or null. */
export async function findHealthToken(
  token: string,
): Promise<{ userId: string; rateWindowStart: string | null; rateCount: number } | null> {
  // The hash is hex, so it is safe inside the filter.
  const hash = hashToken(token);
  const { data, error } = await getDb()
    .from("health_tokens")
    .select("user_id, rate_window_start, rate_count")
    .or(`token_hash.eq.${hash},shortcut_token_hash.eq.${hash}`)
    .maybeSingle();
  if (error) {
    throw new Error("Could not check the token");
  }
  if (!data) return null;
  return {
    userId: String(data.user_id),
    rateWindowStart: data.rate_window_start === null ? null : String(data.rate_window_start),
    rateCount: Number(data.rate_count),
  };
}

/**
 * Takes one request from the token's rate window. Atomic: each step is a conditional update that
 * only applies if the row still has the values that were read. Retries up to 3 times; false when
 * the limit is reached or the row kept changing.
 */
export async function consumeRateSlot(userId: string, nowMs: number): Promise<boolean> {
  const db = getDb();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await db
      .from("health_tokens")
      .select("rate_window_start, rate_count")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      throw new Error("Could not update the rate limit");
    }
    if (!data) return false;

    const windowStart = data.rate_window_start === null ? null : String(data.rate_window_start);
    const count = Number(data.rate_count);
    const step = rateLimitStep(windowStart, count, nowMs);
    if (!step.allowed) return false;

    const expired = windowStart === null || !(nowMs - Date.parse(windowStart) <= RATE_WINDOW_MS);
    if (expired) {
      const cutoff = new Date(nowMs - RATE_WINDOW_MS).toISOString();
      const { data: rows, error: updateError } = await db
        .from("health_tokens")
        .update({ rate_window_start: new Date(nowMs).toISOString(), rate_count: 1 })
        .eq("user_id", userId)
        .or(`rate_window_start.is.null,rate_window_start.lt.${cutoff}`)
        .select("user_id");
      if (updateError) {
        throw new Error("Could not update the rate limit");
      }
      if (rows && rows.length > 0) return true;
    } else {
      const { data: rows, error: updateError } = await db
        .from("health_tokens")
        .update({ rate_count: count + 1 })
        .eq("user_id", userId)
        .eq("rate_window_start", windowStart)
        .eq("rate_count", count)
        .lt("rate_count", RATE_LIMIT_COUNT)
        .select("user_id");
      if (updateError) {
        throw new Error("Could not update the rate limit");
      }
      if (rows && rows.length > 0) return true;
    }
  }
  return false;
}

/**
 * Stores one night. Same date and source merge with the stored row: a field that is missing in the
 * new payload keeps its stored value. Then prunes old rows and stamps the last receive time.
 */
export async function storeHealthSample(
  userId: string,
  payload: HealthPayload,
  now: Date,
  today: string,
): Promise<void> {
  const db = getDb();
  const receivedAt = now.toISOString();

  const { data: existing, error: readError } = await db
    .from("health_samples")
    .select("sleep_minutes, hrv_ms, resting_hr")
    .eq("user_id", userId)
    .eq("date", payload.date)
    .eq("source", payload.source)
    .maybeSingle();
  if (readError) {
    throw new Error("Could not read the Apple Health sample");
  }
  const stored = existing
    ? {
        sleepMinutes: numberOrNull(existing.sleep_minutes),
        hrvMs: numberOrNull(existing.hrv_ms),
        restingHr: numberOrNull(existing.resting_hr),
      }
    : null;
  const merged = mergeHealthValues(stored, payload, sendsInParts(payload.source));

  const { error: upsertError } = await db.from("health_samples").upsert(
    {
      user_id: userId,
      date: payload.date,
      source: payload.source,
      sleep_minutes: merged.sleepMinutes,
      hrv_ms: merged.hrvMs,
      resting_hr: merged.restingHr,
      received_at: receivedAt,
    },
    { onConflict: "user_id,date,source" },
  );
  if (upsertError) {
    throw new Error("Could not store the Apple Health sample");
  }

  const { error: pruneError } = await db
    .from("health_samples")
    .delete()
    .eq("user_id", userId)
    .lt("date", addDays(today, -RETENTION_DAYS));
  if (pruneError) {
    throw new Error("Could not prune the Apple Health samples");
  }

  const { error: stampError } = await db
    .from("health_tokens")
    .update({ last_received_at: receivedAt })
    .eq("user_id", userId);
  if (stampError) {
    throw new Error("Could not update the last received time");
  }
}
