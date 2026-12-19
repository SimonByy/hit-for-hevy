import { sendDueReminders } from "@/lib/reminder-server";

/** Seconds. */
export const maxDuration = 60;

/**
 * Called every few minutes by the database's clock (migration 0009). Open to anyone on purpose: it takes no
 * input, says nothing back, and only sends what is due at that moment anyway, each reminder once a day.
 */
export async function POST() {
  await sendDueReminders().catch(() => undefined);
  return new Response(null, { status: 204 });
}
