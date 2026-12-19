import { describe, expect, it } from "vitest";
import { handledOn, isDue, isPushService, localTime, reminderText } from "@/lib/reminder";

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
