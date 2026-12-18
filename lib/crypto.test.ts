import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken } from "@/lib/crypto";

const key = randomBytes(32);

describe("token encryption", () => {
  it("round-trips a token", () => {
    const encrypted = encryptToken("secret-token", key);
    expect(decryptToken(encrypted, key)).toBe("secret-token");
  });

  it("uses a different IV for the same input", () => {
    const a = encryptToken("same", key);
    const b = encryptToken("same", key);
    expect(a).not.toBe(b);
    expect(a.split(".")[1]).not.toBe(b.split(".")[1]);
  });

  it("throws when the ciphertext is tampered with", () => {
    const parts = encryptToken("secret-token", key).split(".");
    const ciphertext = Buffer.from(parts[3], "base64url");
    ciphertext[0] ^= 0xff;
    parts[3] = ciphertext.toString("base64url");
    expect(() => decryptToken(parts.join("."), key)).toThrow();
  });

  it("throws with the wrong key", () => {
    const encrypted = encryptToken("secret-token", key);
    expect(() => decryptToken(encrypted, randomBytes(32))).toThrow();
  });

  it("throws on a bad format", () => {
    expect(() => decryptToken("not-a-token", key)).toThrow();
    expect(() => decryptToken("v2.a.b.c", key)).toThrow();
    expect(() => decryptToken("v1.AAAA.AAAA.AAAA", key)).toThrow();
  });
});
