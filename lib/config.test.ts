import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/lib/config";

describe("config", () => {
  it("APP_NAME is a non-empty string", () => {
    expect(typeof APP_NAME).toBe("string");
    expect(APP_NAME.length).toBeGreaterThan(0);
  });
});
