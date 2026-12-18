import { describe, expect, it } from "vitest";
import { healthStatusLabel } from "@/lib/health-status";

describe("healthStatusLabel", () => {
  it("is Not connected without a token", () => {
    expect(healthStatusLabel({ connected: false, lastReceivedAt: null })).toBe("Not connected");
  });
  it("is Waiting for data when connected but nothing arrived yet", () => {
    expect(healthStatusLabel({ connected: true, lastReceivedAt: null })).toBe("Waiting for data");
  });
  it("is Connected once data was received", () => {
    expect(healthStatusLabel({ connected: true, lastReceivedAt: "2026-12-17T07:55:00.000Z" })).toBe("Connected");
  });
});
