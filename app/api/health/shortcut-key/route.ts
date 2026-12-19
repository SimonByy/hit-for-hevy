import { assertSameOrigin, jsonError, requireUser } from "@/lib/api";
import { newShortcutKey } from "@/lib/health-server";

/** A fresh key for one start of the iPhone Shortcut. The previous Shortcut key stops working. */
export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  try {
    const token = await newShortcutKey(userId);
    if (token === null) {
      return jsonError(404, "not_connected", "Connect your sleep data first.");
    }
    return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(500, "server_error", "Could not start the Shortcut. Try again.");
  }
}
