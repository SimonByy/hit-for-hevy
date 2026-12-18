import { describe, expect, it } from "vitest";
import { SYNC_COOLDOWN_MS, shortcutUrl, shouldAutoSync } from "@/lib/auto-sync";

describe("shortcutUrl", () => {
  it("runs HIT Health with the token as input", () => {
    expect(shortcutUrl({ token: "hit_abc" })).toBe("shortcuts://run-shortcut?name=HIT%20Health&input=text&text=hit_abc");
  });
  it("uses x-callback with a return link when one is given", () => {
    expect(shortcutUrl({ returnTo: "https://x.test/today" })).toBe(
      "shortcuts://x-callback-url/run-shortcut?name=HIT%20Health&x-success=https%3A%2F%2Fx.test%2Ftoday",
    );
  });
});

describe("shouldAutoSync", () => {
  const now = 1_000_000_000;
  it("starts when connected and last night is missing", () => {
    expect(shouldAutoSync({ connected: true, hasTodayData: false, lastAttempt: null, now })).toBe(true);
  });
  it("does nothing when last night is already in", () => {
    expect(shouldAutoSync({ connected: true, hasTodayData: true, lastAttempt: null, now })).toBe(false);
  });
  it("does nothing when the Shortcut isn't connected", () => {
    expect(shouldAutoSync({ connected: false, hasTodayData: false, lastAttempt: null, now })).toBe(false);
  });
  it("waits 30 minutes between attempts", () => {
    expect(shouldAutoSync({ connected: true, hasTodayData: false, lastAttempt: now - SYNC_COOLDOWN_MS + 1, now })).toBe(false);
    expect(shouldAutoSync({ connected: true, hasTodayData: false, lastAttempt: now - SYNC_COOLDOWN_MS, now })).toBe(true);
  });
});
