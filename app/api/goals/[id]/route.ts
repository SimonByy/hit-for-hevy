import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { goalPatch } from "@/lib/goal-input";

type Context = { params: Promise<{ id: string }> };

async function open(request: Request, { params }: Context): Promise<{ userId: string; id: string } | Response> {
  const denied = assertSameOrigin(request);
  if (denied) return denied;
  const userId = await requireUser();
  if (userId instanceof Response) return userId;
  const id = z.uuid().safeParse((await params).id);
  return id.success ? { userId, id: id.data } : jsonError(404, "not_found", "That goal no longer exists.");
}

export async function PUT(request: Request, context: Context) {
  const goal = await open(request, context);
  if (goal instanceof Response) return goal;
  const parsed = goalPatch.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", "Enter a target that differs from your start.");
  const { data, error } = await getDb()
    .from("goals")
    .update({ start_kg: parsed.data.startKg, target_kg: parsed.data.targetKg })
    .eq("user_id", goal.userId)
    .eq("id", goal.id)
    .select("id")
    .maybeSingle();
  if (error) return jsonError(500, "server_error", "Could not save the goal. Try again.");
  return data ? Response.json({ ok: true }) : jsonError(404, "not_found", "That goal no longer exists.");
}

export async function DELETE(request: Request, context: Context) {
  const goal = await open(request, context);
  if (goal instanceof Response) return goal;
  const { error } = await getDb().from("goals").delete().eq("user_id", goal.userId).eq("id", goal.id);
  return error ? jsonError(500, "server_error", "Could not delete the goal. Try again.") : Response.json({ ok: true });
}
