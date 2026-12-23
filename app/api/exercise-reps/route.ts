import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";

const reps = z.number().int().min(1).max(100);
const body = z.object({
  exerciseTemplateId: z.string().min(1).max(100),
  range: z
    .object({ min: reps, max: reps })
    .refine(({ min, max }) => min <= max)
    .nullable(),
});

const FAILED = "Could not save the rep range. Try again.";

/** Sets the rep range for one exercise. null removes it, so the routine or the default applies again. */
export async function PUT(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the rep range and try again.");
  }
  const { exerciseTemplateId, range } = parsed.data;
  const table = getDb().from("exercise_rep_ranges");
  const { error } =
    range === null
      ? await table.delete().eq("user_id", userId).eq("exercise_template_id", exerciseTemplateId)
      : await table.upsert(
          { user_id: userId, exercise_template_id: exerciseTemplateId, rep_min: range.min, rep_max: range.max },
          { onConflict: "user_id,exercise_template_id" },
        );
  if (error) return jsonError(500, "server_error", FAILED);
  return Response.json({ exerciseTemplateId, range });
}
