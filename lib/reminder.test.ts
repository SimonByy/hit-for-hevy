import { describe, expect, it } from "vitest";
import { handledOn, isDue, isPushService, localTime, reminderText, isNews, workoutText } from "@/lib/reminder";

const day = "2026-12-21";

describe("isDue", () => {
  const at = (time: string, sentOn: string | null = null) => isDue({ time: "07:30:00", sentOn }, { date: day, time });
  it("is due from its time on, for two hours, once a day", () => {
    expect([at("07:29"), at("07:30"), at("07:34"), at("09:30"), at("09:31"), at("23:00")]).toEqual([false, true, true, true, false, false]);
    expect(at("07:30", day)).toBe(false);
    expect(at("07:30", "2026-12-20")).toBe(true);
  });
  it("starts tomorrow when today's time has passed", () => {
    expect(handledOn("07:30", { date: day, time: "07:30" })).toBe(day);
    expect(handledOn("07:30", { date: day, time: "07:29" })).toBeNull();
  });
  it("reads the clock of the user, also at midnight", () => {
    expect(localTime(new Date("2026-12-21T23:05:00Z"), "Europe/Brussels")).toBe("00:05");
    expect(localTime(new Date("2026-06-21T05:30:00Z"), "Europe/Brussels")).toBe("07:30");
  });
});

describe("isPushService", () => {
  it("only accepts the services of browsers", () => {
    for (const ok of ["https://web.push.apple.com/abc", "https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=x"]) {
      expect(isPushService(ok), ok).toBe(true);
    }
    for (const no of ["http://web.push.apple.com/a", "https://evil.example/push.apple.com", "https://push.apple.com.evil.example", "https://evilpush.apple.com.example", "https://web.push.apple.com:8443/a", "https://a@web.push.apple.com/", "https://127.0.0.1/", "nonsense"]) {
      expect(isPushService(no), no).toBe(false);
    }
  });
});

describe("reminderText", () => {
  it("names the workout", () => {
    expect(reminderText("Upper ").title).toBe("Upper is ready");
    expect(reminderText("").title).toBe("Your workout is ready");
  });
});

describe("after a workout", () => {
  const now = new Date("2026-12-21T20:00:00Z");
  const at = (start_time: string, created_at?: string, end_time?: string) => isNews({ start_time, created_at, end_time }, now);
  it("is news shortly after it was saved, not much later", () => {
    expect(at("2026-12-21T18:30:00Z", "2026-12-21T19:58:00Z")).toBe(true);
    expect(at("2026-12-21T15:00:00Z", "2026-12-21T16:30:00Z")).toBe(false);
    expect(at("2026-12-21T18:30:00Z", undefined, "2026-12-21T19:58:00Z")).toBe(true);
  });
  it("is no news when an old workout is added now, or a date makes no sense", () => {
    expect(at("2026-12-01T18:30:00Z", "2026-12-21T19:58:00Z")).toBe(false);
    expect(at("2026-12-21T21:30:00Z", undefined, "2026-12-21T22:58:00Z")).toBe(false);
    expect(at("x")).toBe(false);
  });
  it("gives only the result, best news first", () => {
    expect(workoutText("Legs ", { prs: 3, hit: 6, held: 2 })).toEqual({ title: "3 PRs", body: "6 targets hit, 2 matched last time" });
    expect(workoutText("Legs", { prs: 0, hit: 6, held: 2 })).toEqual({ title: "6 targets hit", body: "2 matched last time" });
    expect(workoutText("Legs", { prs: 1, hit: 0, held: 0 })).toEqual({ title: "1 PR", body: "Legs" });
    expect(workoutText("Legs ", { prs: 0, hit: 0, held: 0 })).toEqual({ title: "Legs", body: "See your sets in HIT" });
  });
});
