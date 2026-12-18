import { jsonError, requireUser } from "@/lib/api";
import { loadHealthStatus } from "@/lib/health-server";

/** Connection state, last received time and the newest values. */
export async function GET() {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  try {
    const status = await loadHealthStatus(userId);
    return Response.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(500, "server_error", "Could not load the Apple Health status. Try again.");
  }
}
