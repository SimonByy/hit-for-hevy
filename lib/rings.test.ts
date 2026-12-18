import { describe, expect, it } from "vitest";
import { nightRings } from "@/lib/rings";
import type { NightSample } from "@/lib/recovery";

const NIGHT = "2026-12-15";

function shift(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function night(date: string, over: Partial<NightSample> = {}): NightSample {
  return { date, source: "apple", sleepMinutes: 420, hrvMs: null, restingHr: null, ...over };
}

/** 20 nights before NIGHT: HRV alternates 40/60 (mean 50, SD 10), resting HR 50/60 (mean 55, SD 5). */
function baseline(count = 20, source = "apple"): NightSample[] {
  return Array.from({ length: count }, (_, i) =>
    night(shift(NIGHT, -(i + 1)), { source, hrvMs: i % 2 ? 40 : 60, restingHr: i % 2 ? 50 : 60 }),
  );
}

const byMetric = (rings: ReturnType<typeof nightRings>) => Object.fromEntries(rings.map((r) => [r.metric, r]));

describe("nightRings", () => {
  it("shows empty rings with dashes when the night has no data", () => {
    const rings = byMetric(nightRings(NIGHT, baseline()));
    for (const ring of Object.values(rings)) {
      expect(ring.fill).toBeNull();
      expect(ring.value).toBe("–");
    }
  });

  it("fills the sleep ring against 8 hours and caps it", () => {
    expect(byMetric(nightRings(NIGHT, [night(NIGHT, { sleepMinutes: 360 })])).sleep.fill).toBe(0.75);
    expect(byMetric(nightRings(NIGHT, [night(NIGHT, { sleepMinutes: 600 })])).sleep.fill).toBe(1);
    expect(byMetric(nightRings(NIGHT, [night(NIGHT, { sleepMinutes: 432 })])).sleep.value).toBe("7 h 12 min");
  });

  it("says it is still learning with fewer than 14 nights from the same source", () => {
    const history = [...baseline(13), night(NIGHT, { hrvMs: 50, restingHr: 55 })];
    const rings = byMetric(nightRings(NIGHT, history));
    expect(rings.hrv.fill).toBeNull();
    expect(rings.hrv.note).toBe("Learning your normal");
    expect(rings.hrv.value).toBe("50 ms");
  });

  it("never mixes sources for the normal", () => {
    const history = [...baseline(20, "garmin"), night(NIGHT, { hrvMs: 50 })];
    expect(byMetric(nightRings(NIGHT, history)).hrv.note).toBe("Learning your normal");
  });

  it("fills HRV at or above the normal and empties it below", () => {
    const at = byMetric(nightRings(NIGHT, [...baseline(), night(NIGHT, { hrvMs: 50 })])).hrv;
    expect(at).toMatchObject({ fill: 1, note: "your normal" });
    const low = byMetric(nightRings(NIGHT, [...baseline(), night(NIGHT, { hrvMs: 40 })])).hrv;
    expect(low).toMatchObject({ fill: 0.5, note: "below your normal" });
    const veryLow = byMetric(nightRings(NIGHT, [...baseline(), night(NIGHT, { hrvMs: 20 })])).hrv;
    expect(veryLow.fill).toBe(0);
    const high = byMetric(nightRings(NIGHT, [...baseline(), night(NIGHT, { hrvMs: 70 })])).hrv;
    expect(high).toMatchObject({ fill: 1, note: "above your normal" });
  });

  it("treats a higher resting heart rate as the worse side", () => {
    const high = byMetric(nightRings(NIGHT, [...baseline(), night(NIGHT, { restingHr: 60 })])).rhr;
    expect(high).toMatchObject({ fill: 0.5, note: "above your normal", value: "60 bpm" });
    const low = byMetric(nightRings(NIGHT, [...baseline(), night(NIGHT, { restingHr: 48 })])).rhr;
    expect(low).toMatchObject({ fill: 1, note: "below your normal" });
  });
});
