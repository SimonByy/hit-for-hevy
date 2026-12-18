import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

const payload = { date: "2026-12-17", source: "apple_shortcut", sleep_minutes: 400 };

test.describe("POST /api/health authentication", () => {
  test("without an Authorization header returns 401", async ({ request }) => {
    const response = await request.post("/api/health", { data: payload });
    expect(response.status()).toBe(401);
    expect((await response.json()).error).toBe("unauthorized");
  });

  test("a token in the query string is refused", async ({ request }) => {
    const response = await request.post("/api/health?token=abc", { data: payload });
    expect(response.status()).toBe(401);
    expect((await response.json()).error).toBe("unauthorized");
  });

  test("a random Bearer token that does not exist returns 401", async ({ request }) => {
    const token = randomBytes(32).toString("base64url");
    const response = await request.post("/api/health", {
      data: payload,
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(response.status()).toBe(401);
    expect((await response.json()).error).toBe("unauthorized");
  });
});

// The Shortcut marks a day as sent when the answer contains "ok"; error answers must never contain it.
test("error answers never contain the text ok", async ({ request }) => {
  const response = await request.post("/api/health", { data: {}, headers: { Authorization: "Bearer hit_" + "x".repeat(40) } });
  expect((await response.text()).toLowerCase()).not.toContain("ok");
});
