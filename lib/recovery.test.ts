import { describe, expect, it } from "vitest";
import {
  badNightsInARow,
  formatSleep,
  isRoughNight,
  JUDGED_NIGHTS,
  judgeNight,
  mean,
  mergeSleepSegments,
  popStdDev,
  type NightSample,
  type Rating,
} from "@/lib/recovery";

const NIGHT = "2026-12-15";

/** Calendar date n days after an ISO date (UTC math, test helper only). */
function shift(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function night(date: string, over: Partial<NightSample> = {}): NightSample {
  return { date, source: "garmin", sleepMinutes: 420, hrvMs: null, restingHr: null, ...over };
}

/**
 * Baseline nights before NIGHT for one source. HRV alternates 40/60 (mean 50, popSD 10),
 * resting HR alternates 50/60 (mean 55, popSD 5).
 */
function baseline(source: string, count: number): NightSample[] {
  return Array.from({ length: count }, (_, i) =>
    night(shift(NIGHT, -1 - i), {
      source,
      sleepMinutes: 420,
      hrvMs: i % 2 === 0 ? 40 : 60,
      restingHr: i % 2 === 0 ? 50 : 60,
    }),
  );
}

const noRatings = new Map<string, Rating>();

describe("judgeNight", () => {
  it("Only 5 HRV measurements known → HRV does not count", () => {
    const history = [
      ...baseline("garmin", 5).map((s) => ({ ...s, restingHr: null })),
      night(NIGHT, { hrvMs: 10, restingHr: null, sleepMinutes: 420 }),
    ];
    expect(judgeNight(NIGHT, history, null).bad).toBe(false);
  });

  it("HRV low, resting HR normal, 7 h sleep → not a bad night", () => {
    const history = [
      ...baseline("garmin", 14),
      night(NIGHT, { hrvMs: 35, restingHr: 55, sleepMinutes: 420 }),
    ];
    expect(judgeNight(NIGHT, history, null).bad).toBe(false);
  });

  it("HRV low and resting HR high → bad night", () => {
    const history = [
      ...baseline("garmin", 14),
      night(NIGHT, { hrvMs: 35, restingHr: 66, sleepMinutes: 420 }),
    ];
    const verdict = judgeNight(NIGHT, history, null);
    expect(verdict.bad).toBe(true);
    expect(verdict.reasons).toEqual(["low_hrv", "high_rhr"]);
  });

  it("No HRV known, resting HR high → bad night", () => {
    const history = [
      ...baseline("garmin", 14),
      night(NIGHT, { hrvMs: null, restingHr: 66, sleepMinutes: 420 }),
    ];
    const verdict = judgeNight(NIGHT, history, null);
    expect(verdict.bad).toBe(true);
    expect(verdict.reasons).toEqual(["high_rhr"]);
  });

  it("Manual Poor wins over good data", () => {
    const history = [
      ...baseline("garmin", 14),
      night(NIGHT, { hrvMs: 60, restingHr: 50, sleepMinutes: 480 }),
    ];
    const verdict = judgeNight(NIGHT, history, "poor");
    expect(verdict.bad).toBe(true);
    expect(verdict.reasons).toEqual(["rated_poor"]);
  });

  it("Manual Good wins over 4 h of sleep", () => {
    const history = [night(NIGHT, { sleepMinutes: 240 })];
    expect(judgeNight(NIGHT, history, "good").bad).toBe(false);
  });

  it("Baseline only within the same source", () => {
    const history = [
      ...baseline("garmin", 14),
      night(NIGHT, { source: "oura", hrvMs: 10, restingHr: null, sleepMinutes: 420 }),
    ];
    expect(judgeNight(NIGHT, history, null).bad).toBe(false);
  });

  it("No data is not a bad night", () => {
    expect(judgeNight(NIGHT, [], null).bad).toBe(false);
    expect(judgeNight(NIGHT, baseline("garmin", 14), null).bad).toBe(false);
  });

  it("Short sleep alone makes a bad night", () => {
    const history = [night(NIGHT, { sleepMinutes: 350 })];
    const verdict = judgeNight(NIGHT, history, null);
    expect(verdict.bad).toBe(true);
    expect(verdict.reasons).toEqual(["short_sleep"]);
  });

  it("Uses one source per night: the one with the most fields", () => {
    const history = [
      night(NIGHT, { source: "apple", sleepMinutes: 300, hrvMs: null, restingHr: null }),
      night(NIGHT, { source: "garmin", sleepMinutes: 420, hrvMs: 50, restingHr: 52 }),
    ];
    const verdict = judgeNight(NIGHT, history, null);
    expect(verdict.source).toBe("garmin");
    expect(verdict.bad).toBe(false);
  });
});

describe("badNightsInARow and isRoughNight", () => {
  it("Yesterday 5h20 and today 5h40 → 2 bad nights in a row", () => {
    const yesterday = shift(NIGHT, -1);
    const history = [night(yesterday, { sleepMinutes: 320 }), night(NIGHT, { sleepMinutes: 340 })];
    expect(badNightsInARow(NIGHT, history, noRatings)).toBe(2);
    expect(isRoughNight(NIGHT, history, noRatings)).toEqual({ rough: true, trigger: "two_bad_nights" });
  });

  it("One night of 5h20 → 1 bad night, not rough", () => {
    const history = [night(NIGHT, { sleepMinutes: 320 })];
    expect(badNightsInARow(NIGHT, history, noRatings)).toBe(1);
    expect(isRoughNight(NIGHT, history, noRatings)).toEqual({ rough: false, trigger: null });
  });

  it("One night of 4h30 → rough (under_5h)", () => {
    const history = [night(NIGHT, { sleepMinutes: 270 })];
    expect(isRoughNight(NIGHT, history, noRatings)).toEqual({ rough: true, trigger: "under_5h" });
  });

  it("Manual Good wins over 4 h of sleep (also not rough)", () => {
    const history = [night(NIGHT, { sleepMinutes: 240 })];
    const ratings = new Map<string, Rating>([[NIGHT, "good"]]);
    expect(badNightsInARow(NIGHT, history, ratings)).toBe(0);
    expect(isRoughNight(NIGHT, history, ratings)).toEqual({ rough: false, trigger: null });
  });

  it("Manual Poor makes tonight rough", () => {
    const ratings = new Map<string, Rating>([[NIGHT, "poor"]]);
    expect(isRoughNight(NIGHT, [], ratings)).toEqual({ rough: true, trigger: "rated_poor" });
  });

  it("A night with no data and no rating stops the streak", () => {
    const history = [night(shift(NIGHT, -2), { sleepMinutes: 200 }), night(NIGHT, { sleepMinutes: 200 })];
    expect(badNightsInARow(NIGHT, history, noRatings)).toBe(1);
  });
});

describe("mergeSleepSegments", () => {
  it("overlapping watch + phone segments counted once", () => {
    const minutes = mergeSleepSegments([
      { start: "2026-12-14T23:00:00Z", end: "2026-12-15T06:00:00Z" },
      { start: "2026-12-14T23:30:00Z", end: "2026-12-15T06:30:00Z" },
    ]);
    expect(minutes).toBe(450);
  });

  it("gaps not counted", () => {
    const minutes = mergeSleepSegments([
      { start: "2026-12-14T23:00:00Z", end: "2026-12-15T01:00:00Z" },
      { start: "2026-12-15T02:00:00Z", end: "2026-12-15T04:00:00Z" },
    ]);
    expect(minutes).toBe(240);
  });

  it("across midnight", () => {
    const minutes = mergeSleepSegments([{ start: "2026-12-14T23:30:00Z", end: "2026-12-15T07:00:00Z" }]);
    expect(minutes).toBe(450);
  });

  it("ignores segments that end before they start and rounds to whole minutes", () => {
    const minutes = mergeSleepSegments([
      { start: "2026-12-15T05:00:00Z", end: "2026-12-15T04:00:00Z" },
      { start: "2026-12-15T05:00:00Z", end: "2026-12-15T05:00:00Z" },
      { start: "2026-12-15T06:00:00Z", end: "2026-12-15T06:01:30Z" },
    ]);
    expect(minutes).toBe(2);
  });

  it("returns 0 for no segments", () => {
    expect(mergeSleepSegments([])).toBe(0);
  });
});

describe("formatSleep", () => {
  it("formats minutes as hours and minutes", () => {
    expect(formatSleep(432)).toBe("7 h 12 min");
    expect(formatSleep(60)).toBe("1 h 0 min");
    expect(formatSleep(45)).toBe("45 min");
  });
});

describe("mean and popStdDev", () => {
  it("uses the population standard deviation", () => {
    expect(mean([40, 60])).toBe(50);
    expect(popStdDev([40, 60])).toBe(10);
  });
});

describe("badNightsInARow: only the judged nights count", () => {
  it("stops at the judged window even when every night is bad", () => {
    const history: NightSample[] = [];
    let date = "2026-12-17";
    for (let back = 0; back < JUDGED_NIGHTS + 10; back++) {
      history.push({ date, source: "apple_health", sleepMinutes: 300, hrvMs: null, restingHr: null });
      date = new Date(Date.UTC(2026, 11, 17 - back - 1)).toISOString().slice(0, 10);
    }
    expect(badNightsInARow("2026-12-17", history, new Map())).toBe(JUDGED_NIGHTS);
  });

  it("counts a shorter run as it is", () => {
    const history: NightSample[] = [
      { date: "2026-12-17", source: "a", sleepMinutes: 300, hrvMs: null, restingHr: null },
      { date: "2026-12-16", source: "a", sleepMinutes: 300, hrvMs: null, restingHr: null },
      { date: "2026-12-15", source: "a", sleepMinutes: 480, hrvMs: null, restingHr: null },
    ];
    expect(badNightsInARow("2026-12-17", history, new Map())).toBe(2);
  });
});
