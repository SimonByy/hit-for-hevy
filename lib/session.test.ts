import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "@/lib/session";

const secret = randomBytes(32);
const now = 1_000_000;
const payload = { uid: "user-1", exp: now + 60_000 };

describe("session tokens", () => {
  it("verifies a freshly signed session", () => {
    const token = signSession(payload, secret);
    expect(verifySession(token, secret, now)).toEqual(payload);
  });

  it("rejects a tampered payload", () => {
    const token = signSession(payload, secret);
    const [, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ uid: "user-2", exp: payload.exp }), "utf8").toString("base64url");
    expect(verifySession(`${forged}.${signature}`, secret, now)).toBeNull();
  });

  it("rejects a tampered signature", () => {
    const token = signSession(payload, secret);
    const [body, signature] = token.split(".");
    const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
    expect(verifySession(`${body}.${flipped}`, secret, now)).toBeNull();
    expect(verifySession(`${body}.short`, secret, now)).toBeNull();
  });

  it("rejects a session signed with another secret", () => {
    const token = signSession(payload, randomBytes(32));
    expect(verifySession(token, secret, now)).toBeNull();
  });

  it("rejects an expired session", () => {
    const token = signSession(payload, secret);
    expect(verifySession(token, secret, payload.exp + 1)).toBeNull();
  });

  it("rejects malformed tokens", () => {
    expect(verifySession("", secret, now)).toBeNull();
    expect(verifySession("one.two.three", secret, now)).toBeNull();
    expect(verifySession("nodot", secret, now)).toBeNull();
  });
});
