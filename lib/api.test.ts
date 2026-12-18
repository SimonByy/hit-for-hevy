import { describe, expect, it } from "vitest";
import { checkSameOrigin } from "@/lib/api";

const APP = "https://app.example.test";

function req(headers: Record<string, string>): Request {
  return new Request("https://app.example.test/api/x", { method: "POST", headers });
}

describe("checkSameOrigin", () => {
  it("allows a matching Origin", () => {
    expect(checkSameOrigin(req({ origin: APP }), APP)).toBeNull();
  });

  it("rejects a mismatched Origin", () => {
    const denied = checkSameOrigin(req({ origin: "https://evil.example" }), APP);
    expect(denied?.status).toBe(403);
  });

  it("falls back to Referer when Origin is missing and allows a matching one", () => {
    expect(checkSameOrigin(req({ referer: `${APP}/today` }), APP)).toBeNull();
  });

  it("rejects a mismatched Referer", () => {
    expect(checkSameOrigin(req({ referer: "https://evil.example/page" }), APP)?.status).toBe(403);
  });

  it("rejects a malformed Referer", () => {
    expect(checkSameOrigin(req({ referer: "not a url" }), APP)?.status).toBe(403);
  });

  it("rejects when both headers are missing", () => {
    expect(checkSameOrigin(req({}), APP)?.status).toBe(403);
  });

  it("rejects an Origin with a different port", () => {
    expect(checkSameOrigin(req({ origin: "https://app.example.test:8443" }), APP)?.status).toBe(403);
  });
});
