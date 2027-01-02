import { describe, expect, it } from "vitest";
import { HEVY_WAIT_MS, hevyWaitStep, waitClock } from "@/lib/hevy-wait";

describe("waiting for Hevy's limit", () => {
  it("waits as long as Hevy's fixed window of 5 minutes", () => {
    expect(HEVY_WAIT_MS).toBe(300_000);
  });

  it("waits until the time, then tries again", () => {
    expect(hevyWaitStep(1_000, 999)).toBe("wait");
    expect(hevyWaitStep(1_000, 1_000)).toBe("retry");
  });

  it("still tries when the phone was locked for a while, but not hours later", () => {
    expect(hevyWaitStep(0, 3_600_000)).toBe("retry");
    expect(hevyWaitStep(0, 3_600_001)).toBe("expired");
  });

  it("shows the time left as minutes and seconds, never below zero", () => {
    expect(waitClock(300_000)).toBe("5:00");
    expect(waitClock(61_200)).toBe("1:02");
    expect(waitClock(900)).toBe("0:01");
    expect(waitClock(-5)).toBe("0:00");
  });
});
