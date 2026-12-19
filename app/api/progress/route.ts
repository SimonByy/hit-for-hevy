import { jsonError, requireUser } from "@/lib/api";
import { loadProgress } from "@/lib/workouts-server";

/** The user's workouts, weigh-ins and goals, for Progress and Goals. */
export async function GET() {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  try {
    return Response.json(await loadProgress(userId), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return jsonError(500, "server_error", "Could not load your progress. Try again.");
  }
}
