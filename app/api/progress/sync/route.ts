import { assertSameOrigin, mapHevyError, requireUser } from "@/lib/api";
import { syncWorkouts } from "@/lib/workouts-server";

/** Seconds. Shorter than the lock in lib/workouts-server.ts. */
export const maxDuration = 60;

/** Reads the next part of the user's workouts from Hevy. The screen repeats this until done. */
export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  try {
    return Response.json(await syncWorkouts(userId), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return mapHevyError(error);
  }
}
