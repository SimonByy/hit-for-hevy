import { assertSameOrigin, requireUser } from "@/lib/api";
import { undoToday } from "@/lib/choice-server";
import { writeErrorResponse } from "@/lib/write-server";

/** Removes today's choice and the moves or skips it made. Same day only, by construction. */
export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  try {
    return Response.json(await undoToday(userId));
  } catch (error) {
    return writeErrorResponse(error);
  }
}
