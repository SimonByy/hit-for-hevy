import { jsonError, mapHevyError, requireUser } from "@/lib/api";
import { listRoutines } from "@/lib/hevy/client";

export async function GET(request: Request) {
  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const folderParam = new URL(request.url).searchParams.get("folderId");
  let folderId: number | null = null;
  if (folderParam !== null) {
    folderId = Number(folderParam);
    if (!Number.isInteger(folderId)) {
      return jsonError(400, "invalid_folder", "Folder id must be a number.");
    }
  }

  try {
    const routines = await listRoutines(userId);
    const filtered = folderId === null ? routines : routines.filter((routine) => routine.folder_id === folderId);
    return Response.json({ routines: filtered });
  } catch (error) {
    return mapHevyError(error);
  }
}
