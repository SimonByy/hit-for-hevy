import "server-only";
import { getEnv } from "@/lib/env";
import { HevyApiError, HevyDisconnectedError, HevyRateLimitError } from "@/lib/hevy/errors";
import { getSessionUserId } from "@/lib/session-server";

export type ApiErrorBody = { error: string; message: string };

/** Standard JSON error response. Never put tokens or secrets in code or message. */
export function jsonError(status: number, code: string, message: string): Response {
  const body: ApiErrorBody = { error: code, message };
  return Response.json(body, { status });
}

/** Pure check: the Origin (or Referer when Origin is absent) must match the app origin. */
export function checkSameOrigin(request: Request, appOrigin: string): Response | null {
  const origin = request.headers.get("origin");
  let requestOrigin: string | null = null;
  if (origin !== null) {
    requestOrigin = origin;
  } else {
    const referer = request.headers.get("referer");
    if (referer !== null) {
      try {
        requestOrigin = new URL(referer).origin;
      } catch {
        requestOrigin = null;
      }
    }
  }
  if (requestOrigin === appOrigin) {
    return null;
  }
  return jsonError(403, "forbidden_origin", "Request came from another site.");
}

/** Returns a 403 Response unless the request comes from the app's own origin, otherwise null. */
export function assertSameOrigin(request: Request): Response | null {
  const appOrigin = new URL(getEnv().NEXT_PUBLIC_APP_URL).origin;
  return checkSameOrigin(request, appOrigin);
}

/** Returns the signed-in user id, or a 401 Response. */
export async function requireUser(): Promise<string | Response> {
  const userId = await getSessionUserId();
  if (!userId) {
    return jsonError(401, "unauthorized", "Sign in first.");
  }
  return userId;
}

/** Maps errors from the Hevy client to a JSON response. */
export function mapHevyError(error: unknown): Response {
  if (error instanceof HevyDisconnectedError) {
    return jsonError(401, "hevy_disconnected", "Your Hevy connection has ended. Connect again.");
  }
  if (error instanceof HevyRateLimitError) {
    return jsonError(429, "rate_limited", "Hevy is busy. Try again in a few minutes.");
  }
  if (error instanceof HevyApiError) {
    return jsonError(502, "hevy_error", "Hevy didn't respond as expected. Try again.");
  }
  return jsonError(500, "server_error", "Something went wrong. Try again.");
}

/** Parses a JSON body. Returns undefined when the body is missing or not valid JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}
