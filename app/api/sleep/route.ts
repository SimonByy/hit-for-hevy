import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { saveSleepRating } from "@/lib/choice-server";
import { writeErrorResponse } from "@/lib/write-server";

const sleepBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rating: z.enum(["poor", "okay", "good"]).nullable(),
});

/** Manual rating of one night. null clears it. */
export async function PUT(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = sleepBody.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the rating and try again.");
  }
  const { date, rating } = parsed.data;

  try {
    await saveSleepRating(userId, date, rating);
    return Response.json({ date, rating });
  } catch (error) {
    return writeErrorResponse(error);
  }
}
