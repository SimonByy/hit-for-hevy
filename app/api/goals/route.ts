import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { goalInput } from "@/lib/goal-input";

export async function POST(request: Request) {
  const denied = assertSameOrigin(request);
  if (denied) return denied;
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  const parsed = goalInput.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", "Enter a target that differs from your start.");
  const goal = parsed.data;
  const db = getDb();
  const templateId = goal.kind === "strength" ? goal.templateId : null;
  if (templateId !== null) {
    const { data, error } = await db
      .from("exercise_info")
      .select("type")
      .eq("user_id", userId)
      .eq("template_id", templateId)
      .maybeSingle();
    if (error) return jsonError(500, "server_error", "Could not save the goal. Try again.");
    if (data?.type !== "weight_reps") return jsonError(400, "invalid_exercise", "Choose an exercise you have logged with weight.");
  }
  const { error } = await db
    .from("goals")
    .insert({ user_id: userId, kind: goal.kind, template_id: templateId, title: goal.kind === "strength" ? goal.title : "", start_kg: goal.startKg, target_kg: goal.targetKg });
  return error ? jsonError(500, "server_error", "Could not save the goal. Try again.") : Response.json({ ok: true });
}
