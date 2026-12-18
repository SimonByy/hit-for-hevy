import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { undoBackup, writeErrorResponse } from "@/lib/write-server";

const undoBody = z.object({
  backupId: z.uuid(),
});

export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = undoBody.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the request and try again.");
  }

  try {
    const result = await undoBackup(userId, parsed.data.backupId);
    return Response.json(result);
  } catch (error) {
    return writeErrorResponse(error);
  }
}
