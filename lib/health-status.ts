/** Pure status of the Apple Health connection, for the Settings row and the Apple Health screen. */

export type HealthConnection = {
  connected: boolean;
  lastReceivedAt: string | null;
};

export type HealthStatusLabel = "Not connected" | "Waiting for data" | "Connected";

/** "Not connected" without a token, "Waiting for data" until a night has arrived, else "Connected". */
export function healthStatusLabel(status: HealthConnection): HealthStatusLabel {
  if (!status.connected) return "Not connected";
  if (status.lastReceivedAt === null) return "Waiting for data";
  return "Connected";
}
