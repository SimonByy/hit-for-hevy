import { mapHevyError, requireUser } from "@/lib/api";
import { listRoutineFolders } from "@/lib/hevy/client";

export async function GET() {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  try {
    const folders = await listRoutineFolders(userId);
    return Response.json({ folders });
  } catch (error) {
    return mapHevyError(error);
  }
}
