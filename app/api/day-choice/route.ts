import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { chooseToday, trainAnyway } from "@/lib/choice-server";
import { writeErrorResponse } from "@/lib/write-server";

const choiceBody = z.union([
  z.object({ choice: z.enum(["match", "move", "skip", "train"]) }),
  z.object({ choice: z.literal("own"), routineId: z.string().min(1).max(200) }),
]);

/** Stores today's rough-night choice (Move and Skip also move the rotation), or a workout for a rest day. */
export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = choiceBody.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the choice and try again.");
  }

  try {
    const result = parsed.data.choice === "own" ? await trainAnyway(userId, parsed.data.routineId) : await chooseToday(userId, parsed.data.choice);
    return Response.json(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
