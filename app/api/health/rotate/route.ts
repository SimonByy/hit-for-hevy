import { assertSameOrigin, jsonError, requireUser } from "@/lib/api";
import { rotateHealthToken } from "@/lib/health-server";

/** New Apple Health token. The old token stops working at once. */
export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  try {
    const token = await rotateHealthToken(userId);
    if (token === null) {
      return jsonError(404, "not_connected", "Connect your sleep data first.");
    }
    return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(500, "server_error", "Could not create a new token. Try again.");
  }
}
