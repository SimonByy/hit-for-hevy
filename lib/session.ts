import { createHmac, timingSafeEqual } from "node:crypto";

export type SessionPayload = { uid: string; exp: number };

/** Signs a session payload. Format: base64url(JSON) + "." + base64url(HMAC-SHA256). exp is epoch milliseconds. */
export function signSession(payload: SessionPayload, secret: Buffer): string {
  const body = Buffer.from(JSON.stringify({ uid: payload.uid, exp: payload.exp }), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

/** Returns the payload when the signature is valid and the session has not expired, otherwise null. */
export function verifySession(token: string, secret: Buffer, now: number = Date.now()): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [body, signature] = parts;

  const expected = createHmac("sha256", secret).update(body).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }

  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const { uid, exp } = data as Record<string, unknown>;
  if (typeof uid !== "string" || typeof exp !== "number" || !Number.isFinite(exp)) {
    return null;
  }
  if (exp < now) {
    return null;
  }
  return { uid, exp };
}
