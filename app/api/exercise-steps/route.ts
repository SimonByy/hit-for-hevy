import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";

const stepBody = z.object({
  exerciseTemplateId: z.string().min(1).max(100),
  stepKg: z.number().positive().max(50).nullable(),
});

/** Sets the weight step for one exercise. null removes the override, so the default applies again. */
export async function PUT(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;

  const userId = await requireUser();
  if (userId instanceof Response) return userId;

  const parsed = stepBody.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "invalid_body", "Check the weight step and try again.");
  }
  const { exerciseTemplateId, stepKg } = parsed.data;
  const db = getDb();

  if (stepKg === null) {
    const { error } = await db
      .from("exercise_steps")
      .delete()
      .eq("user_id", userId)
      .eq("exercise_template_id", exerciseTemplateId);
    if (error) {
      return jsonError(500, "server_error", "Could not save the weight step. Try again.");
    }
    return Response.json({ exerciseTemplateId, stepKg: null });
  }

  const rounded = Math.round(stepKg * 1000) / 1000;
  const { error } = await db
    .from("exercise_steps")
    .upsert(
      { user_id: userId, exercise_template_id: exerciseTemplateId, step_kg: rounded },
      { onConflict: "user_id,exercise_template_id" },
    );
  if (error) {
    return jsonError(500, "server_error", "Could not save the weight step. Try again.");
  }
  return Response.json({ exerciseTemplateId, stepKg: rounded });
}
