/** Result of a call to one of the app's own API routes, as seen by client components. */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string };

const FALLBACK_MESSAGE = "Something went wrong. Try again.";

/** Calls an API route with JSON in and JSON out. Never throws. */
export async function apiRequest<T>(
  url: string,
  options: { method?: "GET" | "PUT" | "POST" | "DELETE"; body?: unknown } = {},
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
    });
  } catch {
    return { ok: false, status: 0, code: "network", message: "No connection. Try again." };
  }

  let payload: unknown = undefined;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const body = (payload ?? {}) as { error?: unknown; message?: unknown };
    return {
      ok: false,
      status: response.status,
      code: typeof body.error === "string" ? body.error : "server_error",
      message: typeof body.message === "string" ? body.message : FALLBACK_MESSAGE,
    };
  }
  return { ok: true, data: payload as T };
}
