import { jsonError } from "@/lib/api";
import { readBodyCapped } from "@/lib/body";
import {
  HEALTH_BODY_LIMIT_BYTES,
  parseBearer,
  parseHealthPayload,
  type HealthErrorCode,
} from "@/lib/health";
import { consumeRateSlot, findHealthToken, storeHealthSample } from "@/lib/health-server";
import { loadTimezone, readClock } from "@/lib/targets-server";

const MESSAGES: Record<HealthErrorCode, string> = {
  invalid_body: "Send a JSON object.",
  invalid_date: "Date must be a real date from two days ago to tomorrow.",
  invalid_source: "Source must be 1 to 40 letters, digits, spaces, _ or -.",
  invalid_value: "A value is out of range.",
  no_data: "No sleep, HRV or resting heart rate in this request.",
};

const INVALID_TOKEN = () => jsonError(401, "unauthorized", "Send your HIT key in an Authorization: Bearer header.");

/**
 * Receives one night from the iPhone Shortcut or the Android app. Auth is the Bearer token only.
 * No session cookie and no same-origin check: this is called by phones. Never logs the token or body.
 */
export async function POST(request: Request) {
  const token = parseBearer(request.headers.get("authorization"));
  // The token is never read from the URL, so ?token= is refused even with a valid header.
  if (new URL(request.url).searchParams.has("token")) return INVALID_TOKEN();

  // Always look up (with an empty value when the header is missing), so a bad token costs the same.
  let owner: Awaited<ReturnType<typeof findHealthToken>>;
  try {
    owner = await findHealthToken(token ?? "");
  } catch {
    return jsonError(500, "server_error", "Something went wrong. Try again.");
  }
  if (token === null || owner === null) return INVALID_TOKEN();

  try {
    const timezone = await loadTimezone(owner.userId);
    const clock = await readClock(timezone);
    const allowed = await consumeRateSlot(owner.userId, clock.now.getTime());
    if (!allowed) {
      return jsonError(429, "rate_limited", "Too many requests. Try again in a few minutes.");
    }

    const declared = Number(request.headers.get("content-length") ?? "0");
    if (declared > HEALTH_BODY_LIMIT_BYTES) {
      return jsonError(413, "body_too_large", "The request is larger than 4 MB.");
    }
    // Counted while reading: stops as soon as the body passes the limit, with or without Content-Length.
    const text = await readBodyCapped(request.body, HEALTH_BODY_LIMIT_BYTES);
    if (text === null) {
      return jsonError(413, "body_too_large", "The request is larger than 4 MB.");
    }

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return jsonError(400, "invalid_body", MESSAGES.invalid_body);
    }

    const parsed = parseHealthPayload(body, timezone, clock.now);
    if ("test" in parsed) {
      return Response.json({ ok: true });
    }
    if ("ignored" in parsed) {
      return Response.json({ ok: true, stored: false });
    }
    if ("error" in parsed) {
      return jsonError(400, parsed.error, MESSAGES[parsed.error]);
    }

    await storeHealthSample(owner.userId, parsed, clock.now, clock.localDate);
    return Response.json({
      ok: true,
      date: parsed.date,
      sleep_minutes: parsed.sleepMinutes,
      hrv_ms: parsed.hrvMs,
      resting_hr: parsed.restingHr,
    });
  } catch {
    return jsonError(500, "server_error", "Something went wrong. Try again.");
  }
}
