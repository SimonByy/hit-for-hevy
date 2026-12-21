import { sendDueReminders, sendWorkoutAlerts } from "@/lib/reminder-server";

/** Seconds. */
export const maxDuration = 60;

/**
 * Called every few minutes by the database's clock (migration 0009). Open to anyone on purpose: it takes no
 * input, says nothing back, and only sends what is due at that moment anyway: each reminder once a day, each workout once.
 */
export async function POST() {
  await Promise.allSettled([sendDueReminders(), sendWorkoutAlerts()]);
  return new Response(null, { status: 204 });
}
