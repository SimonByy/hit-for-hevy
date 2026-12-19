import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { connectHealth } from "@/lib/health-server";

const connectBody = z.object({ consent: z.literal(true) });

/** Creates or replaces the Apple Health token. The token is returned once. */
export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = connectBody.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "consent_required", "Confirm the consent first.");
  }

  try {
    const token = await connectHealth(userId);
    return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(500, "server_error", "Could not connect your sleep data. Try again.");
  }
}
