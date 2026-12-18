import { assertSameOrigin, jsonError, requireUser } from "@/lib/api";
import { disconnectHealth } from "@/lib/health-server";

/** Deletes the Apple Health token and all health samples. Sleep ratings stay. */
export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  try {
    await disconnectHealth(userId);
    return Response.json({ ok: true });
  } catch {
    return jsonError(500, "server_error", "Could not delete the Apple Health data. Try again.");
  }
}
