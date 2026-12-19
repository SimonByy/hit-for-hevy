import { z } from "zod";
import { assertSameOrigin, jsonError, readJson, requireUser } from "@/lib/api";
import { getDb } from "@/lib/db";
import { isRealDate } from "@/lib/health";
import { addDays } from "@/lib/schedule";
import { loadTimezone, readClock } from "@/lib/targets-server";

const date = z.string().refine(isRealDate);
const weighIn = z.object({ date, weightKg: z.number().min(20).max(500) });

async function open(request: Request): Promise<string | Response> {
  return assertSameOrigin(request) ?? (await requireUser());
}

/** Saves the weight of one day. A second one on the same day replaces the first. */
export async function PUT(request: Request) {
  const userId = await open(request);
  if (userId instanceof Response) return userId;
  const parsed = weighIn.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", "Enter a weight between 20 and 500 kg.");
  try {
    const { localDate } = await readClock(await loadTimezone(userId));
    if (parsed.data.date > addDays(localDate, 1)) return jsonError(400, "invalid_date", "That day is still to come.");
    const { error } = await getDb()
      .from("bodyweight")
      .upsert(
        { user_id: userId, date: parsed.data.date, weight_kg: Math.round(parsed.data.weightKg * 100) / 100 },
        { onConflict: "user_id,date" },
      );
    if (error) throw error;
    return Response.json({ ok: true });
  } catch {
    return jsonError(500, "server_error", "Could not save your weight. Try again.");
  }
}

export async function DELETE(request: Request) {
  const userId = await open(request);
  if (userId instanceof Response) return userId;
  const parsed = z.object({ date }).safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "invalid_body", "Choose a day.");
  const { error } = await getDb().from("bodyweight").delete().eq("user_id", userId).eq("date", parsed.data.date);
  return error ? jsonError(500, "server_error", "Could not delete it. Try again.") : Response.json({ ok: true });
}
