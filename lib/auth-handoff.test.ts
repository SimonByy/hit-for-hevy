import { describe, expect, it } from "vitest";
import {
  HANDOFF_TTL_MS,
  isFresh,
  newSecret,
  parseHandoffHashParam,
  parseHandoffSecret,
  sha256Hex,
  STATE_TTL_MS,
} from "@/lib/auth-handoff";

describe("sha256Hex", () => {
  it("matches the known SHA-256 digest of 'abc'", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("returns 64 lowercase hex characters", async () => {
    expect(await sha256Hex(newSecret())).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("newSecret", () => {
  it("returns 43 base64url characters (32 bytes)", () => {
    expect(newSecret()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("does not repeat", () => {
    expect(newSecret()).not.toBe(newSecret());
  });
});

describe("isFresh", () => {
  const now = 10_000_000;

  it("is true within the ttl", () => {
    expect(isFresh(now - 1000, HANDOFF_TTL_MS, now)).toBe(true);
    expect(isFresh(now, STATE_TTL_MS, now)).toBe(true);
  });

  it("is false at and after the ttl", () => {
    expect(isFresh(now - HANDOFF_TTL_MS, HANDOFF_TTL_MS, now)).toBe(false);
    expect(isFresh(now - HANDOFF_TTL_MS - 1, HANDOFF_TTL_MS, now)).toBe(false);
  });

  it("is false for a timestamp in the future", () => {
    expect(isFresh(now + 1, HANDOFF_TTL_MS, now)).toBe(false);
  });
});

describe("parseHandoffHashParam", () => {
  const hash = "a".repeat(64);

  it("accepts 64 hex characters and lowercases them", () => {
    expect(parseHandoffHashParam(hash)).toBe(hash);
    expect(parseHandoffHashParam("A".repeat(64))).toBe(hash);
  });

  it("rejects missing, short, long and non-hex values", () => {
    expect(parseHandoffHashParam(null)).toBeNull();
    expect(parseHandoffHashParam(undefined)).toBeNull();
    expect(parseHandoffHashParam("")).toBeNull();
    expect(parseHandoffHashParam("xyz")).toBeNull();
    expect(parseHandoffHashParam("a".repeat(63))).toBeNull();
    expect(parseHandoffHashParam("a".repeat(65))).toBeNull();
    expect(parseHandoffHashParam(`${"a".repeat(63)}g`)).toBeNull();
  });
});

describe("parseHandoffSecret", () => {
  it("accepts a generated secret", () => {
    const secret = newSecret();
    expect(parseHandoffSecret(secret)).toBe(secret);
  });

  it("rejects wrong types, lengths and characters", () => {
    expect(parseHandoffSecret(undefined)).toBeNull();
    expect(parseHandoffSecret(42)).toBeNull();
    expect(parseHandoffSecret("short")).toBeNull();
    expect(parseHandoffSecret("a".repeat(44))).toBeNull();
    expect(parseHandoffSecret(`${"a".repeat(42)}+`)).toBeNull();
  });
});
