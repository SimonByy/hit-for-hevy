import { describe, expect, it } from "vitest";
import {
  newHealthToken,
  mergeHealthValues,
  formatLastReceived,
  hashToken,
  healthTexts,
  isRealDate,
  parseBearer,
  parseHealthPayload,
  rateLimitStep,
  RATE_LIMIT_COUNT,
  RATE_WINDOW_MS,
} from "@/lib/health";

// "Now" is 2026-12-17 08:00 in Brussels (07:00 UTC). Today is 2026-12-17 in Brussels.
const NOW = new Date("2026-12-17T07:00:00Z");
const TZ = "Europe/Brussels";
const TODAY = "2026-12-17";

describe("parseHealthPayload: spec shape", () => {
  it("reads numbers as they are", () => {
    expect(
      parseHealthPayload({ date: TODAY, source: "apple_health", sleep_minutes: 432, hrv_ms: 58.24, resting_hr: 52 }, TZ, NOW),
    ).toEqual({ date: TODAY, source: "apple_health", sleepMinutes: 432, hrvMs: 58.2, restingHr: 52 });
  });

  it("rounds sleep and resting heart rate to whole numbers", () => {
    const result = parseHealthPayload({ date: TODAY, source: "x", sleep_minutes: 431.6, resting_hr: 52.4 }, TZ, NOW);
    expect(result).toMatchObject({ sleepMinutes: 432, restingHr: 52 });
  });

  it("keeps the metrics that are missing as null", () => {
    expect(parseHealthPayload({ date: TODAY, source: "x", hrv_ms: 40 }, TZ, NOW)).toEqual({
      date: TODAY,
      source: "x",
      sleepMinutes: null,
      hrvMs: 40,
      restingHr: null,
    });
  });
});

describe("parseHealthPayload: Shortcut shape", () => {
  it("reads numeric strings, and empty strings as missing", () => {
    expect(
      parseHealthPayload(
        { date: TODAY, source: "apple_shortcut", sleep_minutes: "", hrv_ms: "58", resting_hr: "52" },
        TZ,
        NOW,
      ),
    ).toEqual({ date: TODAY, source: "apple_shortcut", sleepMinutes: null, hrvMs: 58, restingHr: 52 });
  });

  it("accepts sleep_segments as a JSON string and merges overlapping intervals", () => {
    const segments = JSON.stringify([
      { start: "2026-12-16T23:00:00+01:00", end: "2026-12-17T03:00:00+01:00" },
      { start: "2026-12-17T01:00:00+01:00", end: "2026-12-17T04:00:00+01:00" },
    ]);
    const result = parseHealthPayload({ date: TODAY, source: "apple_shortcut", sleep_segments: segments }, TZ, NOW);
    // 23:00 to 04:00 is five hours, the overlap counts once.
    expect(result).toMatchObject({ sleepMinutes: 300 });
  });

  it("counts only the last night when the Shortcut sends a week of sleep", () => {
    const week = [];
    for (let night = 1; night <= 7; night++) {
      const day = String(17 - night + 1).padStart(2, "0");
      const prev = String(17 - night).padStart(2, "0");
      week.push({ start: `2026-12-${prev}T23:00:00+01:00`, end: `2026-12-${day}T06:00:00+01:00` });
    }
    // Last night: 23:00 to 06:00 plus a short second part after waking briefly.
    week.push({ start: "2026-12-17T06:20:00+01:00", end: "2026-12-17T07:00:00+01:00" });
    const result = parseHealthPayload({ date: TODAY, source: "apple_shortcut", sleep_segments: week }, TZ, NOW);
    expect(result).toMatchObject({ sleepMinutes: 7 * 60 + 40 });
  });

  it("never counts an older night as today's, nor the resting heart rate sent with it", () => {
    const yesterday = [{ start: "2026-12-15T23:00:00+01:00", end: "2026-12-16T06:34:00+01:00" }];
    const base = { date: TODAY, source: "apple_shortcut", sleep_segments: yesterday, resting_hr: "46" };
    expect(parseHealthPayload(base, TZ, NOW)).toEqual({ error: "no_data" });
    // HRV is read over the last 12 hours, so it does belong to this night.
    expect(parseHealthPayload({ ...base, hrv_ms: "58" }, TZ, NOW)).toMatchObject({
      sleepMinutes: null,
      hrvMs: 58,
      restingHr: null,
    });
  });

  it("uses the phone's own offset for the date a night ended", () => {
    // 06:00 on Dec 17 in Tokyo is still Dec 16 in Brussels.
    const tokyo = [{ start: "2026-12-16T23:00:00+09:00", end: "2026-12-17T06:00:00+09:00" }];
    expect(parseHealthPayload({ date: TODAY, source: "apple_shortcut", sleep_segments: tokyo }, TZ, NOW)).toMatchObject({
      sleepMinutes: 420,
    });
    // Without an offset the user's zone decides.
    const utc = [{ start: "2026-12-16T22:00:00Z", end: "2026-12-16T23:30:00Z" }];
    expect(parseHealthPayload({ date: TODAY, source: "apple_shortcut", sleep_segments: utc }, TZ, NOW)).toMatchObject({
      sleepMinutes: 90,
    });
  });

  it("accepts sleep_segments as an array", () => {
    const result = parseHealthPayload(
      {
        date: TODAY,
        source: "apple_shortcut",
        sleep_segments: [
          { start: "2026-12-16T23:00:00+01:00", end: "2026-12-17T01:00:00+01:00" },
          { start: "2026-12-17T01:00:00+01:00", end: "2026-12-17T03:30:00+01:00" },
        ],
      },
      TZ,
      NOW,
    );
    expect(result).toMatchObject({ sleepMinutes: 270 });
  });

  it("lets segments win over a sleep_minutes value sent alongside", () => {
    const result = parseHealthPayload(
      {
        date: TODAY,
        source: "apple_shortcut",
        sleep_minutes: "600",
        sleep_segments: [{ start: "2026-12-16T23:00:00+01:00", end: "2026-12-17T01:00:00+01:00" }],
      },
      TZ,
      NOW,
    );
    expect(result).toMatchObject({ sleepMinutes: 120 });
  });

  it("treats an empty segment list as missing and uses sleep_minutes", () => {
    const result = parseHealthPayload(
      { date: TODAY, source: "apple_shortcut", sleep_minutes: "400", sleep_segments: "[]" },
      TZ,
      NOW,
    );
    expect(result).toMatchObject({ sleepMinutes: 400 });
  });

  it("rejects segments that are not valid JSON", () => {
    expect(parseHealthPayload({ date: TODAY, source: "x", sleep_segments: "[{" }, TZ, NOW)).toEqual({
      error: "invalid_body",
    });
  });

  it("rejects segments that are only junk", () => {
    const result = parseHealthPayload(
      { date: TODAY, source: "x", sleep_segments: [{ start: "nope", end: "also nope" }] },
      TZ,
      NOW,
    );
    expect(result).toEqual({ error: "invalid_value" });
  });

  it("rejects a numeric value that is not a number", () => {
    expect(parseHealthPayload({ date: TODAY, source: "x", hrv_ms: "abc" }, TZ, NOW)).toEqual({ error: "invalid_value" });
  });
});

// Life Dashboard Companion (Health Connect) shape, built from the field names in the spec.
const connectBody = {
  source: "health_connect",
  timezone: "Europe/Brussels",
  sleep: [
    {
      session_end_time: "2026-12-17T07:30:00+01:00",
      duration_seconds: 28800,
      stages: [
        { stage: "awake", start_time: "2026-12-16T23:30:00+01:00", end_time: "2026-12-16T23:50:00+01:00", duration_seconds: 1200 },
        { stage: "light", start_time: "2026-12-16T23:50:00+01:00", end_time: "2026-12-17T01:50:00+01:00", duration_seconds: 7200 },
        { stage: "deep", start_time: "2026-12-17T01:50:00+01:00", end_time: "2026-12-17T03:20:00+01:00", duration_seconds: 5400 },
        { stage: "rem", start_time: "2026-12-17T03:20:00+01:00", end_time: "2026-12-17T04:20:00+01:00", duration_seconds: 3600 },
        { stage: "awake", start_time: "2026-12-17T04:20:00+01:00", end_time: "2026-12-17T04:30:00+01:00", duration_seconds: 600 },
        { stage: "light", start_time: "2026-12-17T04:30:00+01:00", end_time: "2026-12-17T07:30:00+01:00", duration_seconds: 10800 },
      ],
    },
  ],
  heart_rate_variability: [
    { heart_rate_variability_millis: 50, time: "2026-12-17T02:00:00+01:00" },
    { heart_rate_variability_millis: 60, time: "2026-12-17T05:00:00+01:00" },
    { heart_rate_variability_millis: 200, time: "2026-12-17T12:00:00+01:00" },
  ],
  resting_heart_rate: [
    { bpm: 55, time: "2026-12-17T06:00:00+01:00" },
    { bpm: 52, time: "2026-12-17T07:00:00+01:00" },
    { bpm: 40, time: "2026-12-16T07:00:00+01:00" },
  ],
};

describe("parseHealthPayload: Health Connect shape", () => {
  it("sums the sleep stages (awake excluded), averages HRV in the session, takes the latest resting HR", () => {
    expect(parseHealthPayload(connectBody, TZ, NOW)).toEqual({
      date: TODAY,
      source: "health_connect",
      // light 120 + deep 90 + rem 60 + light 180 = 450; awake 30 excluded.
      sleepMinutes: 450,
      // 50 and 60 are inside the session window (23:30 to 07:30); 200 is after it.
      hrvMs: 55,
      restingHr: 52,
    });
  });

  it("uses duration_seconds when there are no stages", () => {
    const body = { ...connectBody, sleep: [{ ...connectBody.sleep[0], stages: [] }] };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ sleepMinutes: 480 });
  });

  it("leaves HRV empty when no sample falls inside the session window", () => {
    const body = {
      ...connectBody,
      heart_rate_variability: [
        { heart_rate_variability_millis: 40, time: "2026-12-17T14:00:00+01:00" },
        { heart_rate_variability_millis: 44, time: "2026-12-17T18:00:00+01:00" },
      ],
    };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ sleepMinutes: 450, hrvMs: null });
  });

  it("derives the date in the timezone sent by the app", () => {
    // 01:30 UTC is still 16 December in New York.
    const body = { ...connectBody, timezone: "America/New_York", sleep: [{ session_end_time: "2026-12-17T01:30:00Z", duration_seconds: 14400, stages: [] }] };
    const result = parseHealthPayload(body, TZ, new Date("2026-12-17T12:00:00Z"));
    expect(result).toMatchObject({ date: "2026-12-16", sleepMinutes: 240 });
  });

  it("uses the user's timezone when the app sends none", () => {
    const { timezone: _ignored, ...rest } = connectBody;
    void _ignored;
    expect(parseHealthPayload(rest, TZ, NOW)).toMatchObject({ date: TODAY });
  });

  it("accepts and ignores a payload without sleep or heart measurement", () => {
    // A refusal would be offered again for a week; syncs without anything for us are normal.
    expect(parseHealthPayload({ source: "health_connect", sleep: [] }, TZ, NOW)).toEqual({ ignored: true });
    expect(parseHealthPayload({ source: "healthkit_ios", steps: [{ count: 412 }] }, TZ, NOW)).toEqual({ ignored: true });
  });

  it("takes last night from a first sync of 7 days, also when an older night was longer", () => {
    const sleep = [6, 5, 4, 3, 2, 1].map((back) => ({
      session_end_time: `2026-12-${String(17 - back).padStart(2, "0")}T07:00:00Z`,
      duration_seconds: 9 * 3600,
      stages: [],
    }));
    const last = { session_end_time: "2026-12-17T05:30:00Z", duration_seconds: 5 * 3600, stages: [] };
    expect(parseHealthPayload({ source: "health_connect", sleep: [last, ...sleep] }, TZ, NOW)).toMatchObject({
      date: TODAY,
      sleepMinutes: 300,
    });
  });

  it("picks the real night over a longer time in bed on the same morning", () => {
    const session = (end: string, hours: number, asleepFrom: string) => ({
      session_end_time: end,
      duration_seconds: hours * 3600,
      stages: [{ stage: "light", start_time: asleepFrom, end_time: end, duration_seconds: 0 }],
    });
    const sleep = [
      session("2026-12-17T06:00:00Z", 9, "2026-12-17T05:30:00Z"),
      session("2026-12-17T06:10:00Z", 6, "2026-12-17T00:10:00Z"),
    ];
    expect(parseHealthPayload({ source: "healthkit_ios", sleep }, TZ, NOW)).toMatchObject({ sleepMinutes: 360 });
  });

  it("adds up a night in two parts, but not another device's copy of it", () => {
    const part = (start: string, end: string) => ({
      session_end_time: end,
      duration_seconds: (Date.parse(end) - Date.parse(start)) / 1000,
      stages: [],
    });
    const first = part("2026-12-16T22:00:00Z", "2026-12-17T01:30:00Z");
    const second = part("2026-12-17T02:00:00Z", "2026-12-17T06:00:00Z");
    const copy = part("2026-12-17T02:10:00Z", "2026-12-17T05:50:00Z");
    expect(parseHealthPayload({ source: "health_connect", sleep: [first, second, copy] }, TZ, NOW)).toMatchObject({
      sleepMinutes: 450,
    });
  });

  it("never takes a daytime nap for the night", () => {
    const nap = { session_end_time: "2026-12-17T12:40:00+01:00", duration_seconds: 2400, stages: [] };
    expect(parseHealthPayload({ source: "health_connect", sleep: [nap] }, TZ, NOW)).toEqual({ ignored: true });
    // A long sleep after a night shift is the night.
    const shift = { session_end_time: "2026-12-17T16:00:00+01:00", duration_seconds: 6 * 3600, stages: [] };
    expect(parseHealthPayload({ source: "health_connect", sleep: [nap, shift] }, TZ, NOW)).toMatchObject({ sleepMinutes: 360 });
  });

  it("keeps today's resting heart rate next to an old night", () => {
    const sleep = [{ session_end_time: "2026-12-12T06:00:00Z", duration_seconds: 28800, stages: [] }];
    const resting_heart_rate = [{ bpm: 52, time: "2026-12-17T06:00:00Z" }];
    expect(parseHealthPayload({ source: "health_connect", sleep, resting_heart_rate }, TZ, NOW)).toMatchObject({
      date: TODAY,
      sleepMinutes: null,
      restingHr: 52,
    });
  });

  it("survives impossible durations and times", () => {
    for (const duration_seconds of [1e300, -1e300, 1e15, -5]) {
      const sleep = [{ session_end_time: "2026-12-17T06:00:00Z", duration_seconds, stages: [] }];
      expect(() => parseHealthPayload({ source: "health_connect", sleep }, TZ, NOW)).not.toThrow();
    }
    const sleep = [{ session_end_time: "+275760-09-13T00:00:00Z", duration_seconds: 60, stages: [] }];
    expect(() => parseHealthPayload({ source: "health_connect", sleep }, TZ, NOW)).not.toThrow();
  });

  it("ignores screen time", () => {
    expect(parseHealthPayload({ source: "screen_time", screen_time: [] }, TZ, NOW)).toEqual({ ignored: true });
  });

  it("ignores old nights from a backfill", () => {
    const sleep = [{ session_end_time: "2026-10-04T06:30:00Z", duration_seconds: 28800, stages: [] }];
    expect(parseHealthPayload({ source: "health_connect", backfill: true, sleep }, TZ, NOW)).toEqual({ ignored: true });
  });

  it("reads the stages of the iPhone app: in bed is not sleep", () => {
    const stages = [
      { stage: "in_bed", start_time: "2026-12-16T22:00:00Z", end_time: "2026-12-17T06:00:00Z", duration_seconds: 28800 },
      { stage: "light", start_time: "2026-12-16T22:30:00Z", end_time: "2026-12-17T05:30:00Z", duration_seconds: 25200 },
    ];
    const sleep = [{ session_end_time: "2026-12-17T06:00:00Z", duration_seconds: 28800, stages }];
    expect(parseHealthPayload({ source: "healthkit_ios", sleep }, TZ, NOW)).toMatchObject({
      source: "healthkit_ios",
      sleepMinutes: 420,
    });
  });

  it("returns a test ping for test:true, without any data", () => {
    expect(parseHealthPayload({ source: "health_connect", test: true }, TZ, NOW)).toEqual({ test: true });
  });

  it("ignores keys it does not use", () => {
    const body = { ...connectBody, steps: [{ count: 9000 }], weight: 81 };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ sleepMinutes: 450 });
  });
});

describe("parseHealthPayload: validation", () => {
  const base = { date: TODAY, source: "apple_shortcut", sleep_minutes: 400 };

  it("accepts today, two days back and one day ahead", () => {
    for (const date of ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]) {
      expect(parseHealthPayload({ ...base, date }, TZ, NOW)).toMatchObject({ date });
    }
  });

  it("rejects dates outside the window", () => {
    expect(parseHealthPayload({ ...base, date: "2026-12-14" }, TZ, NOW)).toEqual({ error: "invalid_date" });
    expect(parseHealthPayload({ ...base, date: "2026-12-19" }, TZ, NOW)).toEqual({ error: "invalid_date" });
  });

  it("rejects dates that do not exist or are malformed", () => {
    expect(parseHealthPayload({ ...base, date: "2026-02-30" }, TZ, NOW)).toEqual({ error: "invalid_date" });
    expect(parseHealthPayload({ ...base, date: "17-12-2026" }, TZ, NOW)).toEqual({ error: "invalid_date" });
    expect(parseHealthPayload({ source: "x", sleep_minutes: 400 }, TZ, NOW)).toEqual({ error: "invalid_date" });
  });

  it("checks the date against the user's time zone", () => {
    // 23:30 UTC on 17 Dec is already 18 Dec in Brussels, so the window there starts on 16 Dec.
    const late = new Date("2026-12-17T23:30:00Z");
    expect(parseHealthPayload({ ...base, date: "2026-12-15" }, TZ, late)).toEqual({ error: "invalid_date" });
    expect(parseHealthPayload({ ...base, date: "2026-12-15" }, "UTC", late)).toMatchObject({ date: "2026-12-15" });
  });

  it("rejects sleep outside 0..1440 minutes", () => {
    expect(parseHealthPayload({ ...base, sleep_minutes: 1441 }, TZ, NOW)).toEqual({ error: "invalid_value" });
    expect(parseHealthPayload({ ...base, sleep_minutes: -1 }, TZ, NOW)).toEqual({ error: "invalid_value" });
    expect(parseHealthPayload({ ...base, sleep_minutes: 1440 }, TZ, NOW)).toMatchObject({ sleepMinutes: 1440 });
  });

  it("rejects HRV outside 1..500 and resting heart rate outside 20..250", () => {
    expect(parseHealthPayload({ ...base, hrv_ms: 0 }, TZ, NOW)).toEqual({ error: "invalid_value" });
    expect(parseHealthPayload({ ...base, hrv_ms: 501 }, TZ, NOW)).toEqual({ error: "invalid_value" });
    expect(parseHealthPayload({ ...base, resting_hr: 19 }, TZ, NOW)).toEqual({ error: "invalid_value" });
    expect(parseHealthPayload({ ...base, resting_hr: 251 }, TZ, NOW)).toEqual({ error: "invalid_value" });
    expect(parseHealthPayload({ ...base, resting_hr: 250 }, TZ, NOW)).toMatchObject({ restingHr: 250 });
  });

  it("returns no_data when every metric is missing", () => {
    expect(parseHealthPayload({ date: TODAY, source: "apple_shortcut", sleep_minutes: "", hrv_ms: "", resting_hr: "" }, TZ, NOW)).toEqual({
      error: "no_data",
    });
    expect(parseHealthPayload({ date: TODAY, source: "apple_shortcut" }, TZ, NOW)).toEqual({ error: "no_data" });
  });

  it("checks the source: lowercase letters, digits, space, underscore, dash, 1 to 40 characters", () => {
    expect(parseHealthPayload({ ...base, source: "Apple" }, TZ, NOW)).toEqual({ error: "invalid_source" });
    expect(parseHealthPayload({ ...base, source: "" }, TZ, NOW)).toEqual({ error: "invalid_source" });
    expect(parseHealthPayload({ ...base, source: "a".repeat(41) }, TZ, NOW)).toEqual({ error: "invalid_source" });
    expect(parseHealthPayload({ ...base, source: "a".repeat(40) }, TZ, NOW)).toMatchObject({ source: "a".repeat(40) });
    expect(parseHealthPayload({ ...base, source: "my-watch 2" }, TZ, NOW)).toMatchObject({ source: "my-watch 2" });
  });

  it("rejects a body that is not an object", () => {
    expect(parseHealthPayload(null, TZ, NOW)).toEqual({ error: "invalid_body" });
    expect(parseHealthPayload([1, 2], TZ, NOW)).toEqual({ error: "invalid_body" });
    expect(parseHealthPayload("text", TZ, NOW)).toEqual({ error: "invalid_body" });
  });

  it("returns a test ping for a Shortcut-style body with test:true", () => {
    expect(parseHealthPayload({ test: true }, TZ, NOW)).toEqual({ test: true });
  });

  it("ignores unknown keys", () => {
    expect(parseHealthPayload({ ...base, foo: { bar: 1 }, weight_kg: 80 }, TZ, NOW)).toMatchObject({ sleepMinutes: 400 });
  });
});

describe("isRealDate", () => {
  it("accepts real calendar days only", () => {
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("2027-02-29")).toBe(false);
    expect(isRealDate("2026-1-05")).toBe(false);
  });
});

describe("parseBearer", () => {
  it("reads the token from a Bearer header", () => {
    expect(parseBearer("Bearer abcdefghijklmnopqrstuvwxyz0123")).toBe("abcdefghijklmnopqrstuvwxyz0123");
    expect(parseBearer("bearer abcdefghijklmnopqrstuvwxyz0123")).toBe("abcdefghijklmnopqrstuvwxyz0123");
  });

  it("returns null without a header, with another scheme, or with a short value", () => {
    expect(parseBearer(null)).toBeNull();
    expect(parseBearer("Basic abcdefghijklmnopqrstuvwxyz0123")).toBeNull();
    expect(parseBearer("Bearer short")).toBeNull();
    expect(parseBearer("Bearer ")).toBeNull();
  });
});

describe("hashToken", () => {
  it("is the SHA-256 hex digest", () => {
    expect(hashToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("rateLimitStep", () => {
  const start = "2026-12-17T07:00:00.000Z";
  const startMs = Date.parse(start);

  it("starts a window on the first request", () => {
    expect(rateLimitStep(null, 0, startMs)).toEqual({ allowed: true, windowStart: start, count: 1 });
  });

  it("counts within the window and blocks after 30", () => {
    expect(rateLimitStep(start, RATE_LIMIT_COUNT - 1, startMs + 1000)).toEqual({ allowed: true, windowStart: start, count: RATE_LIMIT_COUNT });
    expect(rateLimitStep(start, RATE_LIMIT_COUNT, startMs + 1000)).toEqual({ allowed: false, windowStart: start, count: RATE_LIMIT_COUNT });
  });

  it("resets the window when it is older than 10 minutes", () => {
    const later = startMs + RATE_WINDOW_MS + 1;
    expect(rateLimitStep(start, RATE_LIMIT_COUNT, later)).toEqual({
      allowed: true,
      windowStart: new Date(later).toISOString(),
      count: 1,
    });
  });

  it("keeps the window at exactly 10 minutes", () => {
    const edge = startMs + RATE_WINDOW_MS;
    expect(rateLimitStep(start, RATE_LIMIT_COUNT, edge).allowed).toBe(false);
  });
});

describe("formatLastReceived", () => {
  const now = new Date("2026-12-17T07:00:00Z"); // 08:00 in Brussels

  it("says today with the time in the user's zone, 24 h", () => {
    expect(formatLastReceived(new Date("2026-12-17T07:41:00+01:00"), TZ, now)).toBe("today 07:41");
  });

  it("says yesterday for the day before", () => {
    expect(formatLastReceived(new Date("2026-12-16T07:55:00+01:00"), TZ, now)).toBe("yesterday 07:55");
  });

  it("shows a short date for older days", () => {
    expect(formatLastReceived(new Date("2026-12-14T07:55:00+01:00"), TZ, now)).toBe("Dec 14 07:55");
  });

  it("uses the zone for the day boundary", () => {
    // 23:30 UTC on 16 Dec is already 17 Dec in Brussels.
    expect(formatLastReceived(new Date("2026-12-16T23:30:00Z"), TZ, now)).toBe("today 00:30");
  });
});

describe("healthTexts", () => {
  it("lists only the metrics that are present", () => {
    expect(healthTexts({ sleep_minutes: 432, hrv_ms: 58.4, resting_hr: 52 })).toEqual(["7 h 12 min", "HRV 58 ms", "Resting HR 52"]);
    expect(healthTexts({ sleep_minutes: null, hrv_ms: null, resting_hr: 52 })).toEqual(["Resting HR 52"]);
    expect(healthTexts({ sleep_minutes: null, hrv_ms: null, resting_hr: null })).toEqual([]);
  });
});

describe("Life Dashboard Companion: examples copied from its docs/webhook.md", () => {
  it("parses the documented sleep, HRV and resting HR samples", () => {
    const body = {
      timestamp: "2026-10-04T07:05:00Z", app_version: "1.36.0", source: "health_connect", timezone: "UTC", sequence: 12,
      sleep: [
        {
          session_end_time: "2026-10-04T06:30:00Z",
          duration_seconds: 28800,
          stages: [{ stage: "deep", start_time: "2026-10-03T23:00:00Z", end_time: "2026-10-04T01:00:00Z", duration_seconds: 7200 }],
        },
      ],
      resting_heart_rate: [{ bpm: 58, time: "2026-10-04T07:00:00Z" }],
      heart_rate_variability: [{ heart_rate_variability_millis: 42.5, time: "2026-10-04T03:10:00Z" }],
      daily_totals: [{ date: "2026-10-04", steps: 1200 }],
    };
    const result = parseHealthPayload(body, "UTC", new Date("2026-10-04T08:00:00Z"));
    expect(result).toEqual({ date: "2026-10-04", source: "health_connect", sleepMinutes: 120, hrvMs: 42.5, restingHr: 58 });
  });
});

describe("Health Connect: night, naps and no-sleep rules", () => {
  const session = (end: string, duration: number, stages: unknown[] = []) => ({
    session_end_time: end,
    duration_seconds: duration,
    stages,
  });

  it("gives null, not 0, when the session has stages but none of them is asleep", () => {
    const awakeOnly = [
      { stage: "awake", start_time: "2026-12-16T23:30:00+01:00", end_time: "2026-12-17T07:30:00+01:00", duration_seconds: 28800 },
    ];
    const body = { ...connectBody, sleep: [session("2026-12-17T07:30:00+01:00", 28800, awakeOnly)] };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ date: TODAY, sleepMinutes: null, restingHr: 52 });
  });

  it("gives null when the stage names are not sleep stages", () => {
    const other = [
      { stage: "unknown", start_time: "2026-12-16T23:30:00+01:00", end_time: "2026-12-17T07:30:00+01:00" },
    ];
    const body = { ...connectBody, sleep: [session("2026-12-17T07:30:00+01:00", 28800, other)] };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ sleepMinutes: null });
  });

  it("uses the duration when the stage list is empty", () => {
    const body = { ...connectBody, sleep: [session("2026-12-17T07:30:00+01:00", 27000, [])] };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ sleepMinutes: 450 });
  });

  it("ignores a longer nap that ends after 14:00 when a night session exists", () => {
    const body = {
      ...connectBody,
      sleep: [
        session("2026-12-17T15:00:00+01:00", 36000),
        session("2026-12-17T07:30:00+01:00", 28800),
      ],
    };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ date: TODAY, sleepMinutes: 480 });
  });

  it("picks the longest session among the ones that end before 14:00", () => {
    const body = {
      ...connectBody,
      sleep: [
        session("2026-12-17T07:30:00+01:00", 21600),
        session("2026-12-17T06:00:00+01:00", 28800),
      ],
    };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ sleepMinutes: 480 });
  });

  it("takes the longest session overall when none ends before 14:00, and uses its date", () => {
    const body = {
      ...connectBody,
      sleep: [session("2026-12-16T15:00:00+01:00", 36000), session("2026-12-16T16:00:00+01:00", 7200)],
    };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ date: "2026-12-16", sleepMinutes: 600 });
  });

  it("decides before 14:00 in the time zone sent by the app", () => {
    // 14:30 UTC is 09:30 in New York (a night) but 15:30 in Brussels (a nap).
    const body = {
      source: "health_connect",
      timezone: "America/New_York",
      sleep: [session("2026-12-17T14:30:00Z", 28800), session("2026-12-17T20:00:00Z", 36000)],
      resting_heart_rate: [{ bpm: 52, time: "2026-12-17T14:00:00Z" }],
    };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ date: TODAY, sleepMinutes: 480 });
  });

  it("keeps only the resting heart rate when it arrives without a sleep session", () => {
    const body = { ...connectBody, sleep: [] };
    expect(parseHealthPayload(body, TZ, NOW)).toEqual({
      date: TODAY,
      source: "health_connect",
      sleepMinutes: null,
      hrvMs: null,
      restingHr: 52,
    });
  });

  it("averages only the HRV inside the chosen session window", () => {
    const body = {
      ...connectBody,
      heart_rate_variability: [
        { heart_rate_variability_millis: 50, time: "2026-12-17T02:00:00+01:00" },
        { heart_rate_variability_millis: 90, time: "2026-12-17T12:00:00+01:00" },
      ],
    };
    expect(parseHealthPayload(body, TZ, NOW)).toMatchObject({ hrvMs: 50 });
  });
});

describe("mergeHealthValues", () => {
  it("keeps the night when an app that sends in parts reports a nap later that day", () => {
    const stored = { sleepMinutes: 420, hrvMs: 55, restingHr: 52 };
    const nap = { sleepMinutes: 40, hrvMs: 80, restingHr: 51 };
    expect(mergeHealthValues(stored, nap, true)).toEqual({ sleepMinutes: 420, hrvMs: 55, restingHr: 51 });
    // A night that was read before it ended comes back longer.
    expect(mergeHealthValues(nap, stored, true)).toEqual(stored);
    // The Shortcut always sends the whole night, so its newest value counts.
    expect(mergeHealthValues(stored, nap)).toEqual(nap);
  });

  it("keeps the stored value for a field that is null in the new payload", () => {
    expect(
      mergeHealthValues(
        { sleepMinutes: 420, hrvMs: 55, restingHr: 52 },
        { sleepMinutes: null, hrvMs: 60, restingHr: null },
      ),
    ).toEqual({ sleepMinutes: 420, hrvMs: 60, restingHr: 52 });
  });

  it("uses the new value when it is present", () => {
    expect(
      mergeHealthValues({ sleepMinutes: 420, hrvMs: 55, restingHr: 52 }, { sleepMinutes: 480, hrvMs: 61, restingHr: 50 }),
    ).toEqual({ sleepMinutes: 480, hrvMs: 61, restingHr: 50 });
  });

  it("gives null for a field with nothing stored and nothing new", () => {
    expect(mergeHealthValues(null, { sleepMinutes: null, hrvMs: 40, restingHr: null })).toEqual({
      sleepMinutes: null,
      hrvMs: 40,
      restingHr: null,
    });
  });
});

describe("Shortcut without a Value filter: the server skips In Bed and Awake", () => {
  it("counts only real sleep, with English and Dutch labels", () => {
    const segments = [
      { start: "2026-12-16T23:00:00+01:00", end: "2026-12-17T07:00:00+01:00", value: "In bed" },
      { start: "2026-12-16T23:30:00+01:00", end: "2026-12-17T03:00:00+01:00", value: "Core" },
      { start: "2026-12-17T03:00:00+01:00", end: "2026-12-17T03:20:00+01:00", value: "Wakker" },
      { start: "2026-12-17T03:20:00+01:00", end: "2026-12-17T06:30:00+01:00", value: "Diep" },
      { start: "2026-12-17T06:30:00+01:00", end: "2026-12-17T06:40:00+01:00", value: "Awake" },
    ];
    const result = parseHealthPayload({ date: "2026-12-17", source: "apple_shortcut", sleep_segments: JSON.stringify(segments) }, TZ, NOW);
    expect(result).toMatchObject({ sleepMinutes: 400 });
  });
});

describe("Life Dashboard Companion for iPhone (healthkit_ios)", () => {
  it("uses the same shape, excludes in_bed, and keeps its own source", () => {
    const body = {
      source: "healthkit_ios",
      timezone: "Europe/Brussels",
      sleep: [
        {
          session_end_time: "2026-12-17T06:00:00Z",
          duration_seconds: 28800,
          stages: [
            { stage: "in_bed", start_time: "2026-12-16T22:00:00Z", end_time: "2026-12-17T06:00:00Z", duration_seconds: 28800 },
            { stage: "light", start_time: "2026-12-16T22:30:00Z", end_time: "2026-12-17T02:30:00Z", duration_seconds: 14400 },
            { stage: "rem", start_time: "2026-12-17T02:30:00Z", end_time: "2026-12-17T05:30:00Z", duration_seconds: 10800 },
          ],
        },
      ],
      heart_rate_variability: [{ heart_rate_variability_millis: 61.2, time: "2026-12-17T03:00:00Z" }],
      resting_heart_rate: [{ bpm: 51, time: "2026-12-17T06:30:00Z" }],
    };
    expect(parseHealthPayload(body, TZ, NOW)).toEqual({ date: "2026-12-17", source: "healthkit_ios", sleepMinutes: 420, hrvMs: 61.2, restingHr: 51 });
  });
});

describe("Shortcut text with doubled braces (as Apple Intelligence built it)", () => {
  it("still reads the segments", () => {
    const text = '[{{"start":"2026-12-17T00:00:00+01:00","end":"2026-12-17T06:00:00+01:00","value":"Kern"}},{{"start":"2026-12-17T06:00:00+01:00","end":"2026-12-17T06:20:00+01:00","value":"Wakker"}}]';
    expect(parseHealthPayload({ date: "2026-12-17", source: "apple_shortcut", sleep_segments: text, hrv_ms: "", resting_hr: "52" }, TZ, NOW)).toMatchObject({ sleepMinutes: 360, restingHr: 52, hrvMs: null });
  });
  it("still rejects text that is not JSON at all", () => {
    expect(parseHealthPayload({ date: "2026-12-17", source: "apple_shortcut", sleep_segments: "not json" }, TZ, NOW)).toEqual({ error: "invalid_body" });
  });
});

describe("health token format", () => {
  it("starts with hit_ so a Shortcut can recognise it on the clipboard", () => {
    const token = newHealthToken();
    expect(token.startsWith("hit_")).toBe(true);
    expect(parseBearer(`Bearer ${token}`)).toBe(token);
  });
});
