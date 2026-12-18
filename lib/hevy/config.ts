import "server-only";
import { getEnv } from "@/lib/env";

/** OAuth redirect URI registered with Hevy: <app URL>/api/auth/callback. */
export function redirectUri(): string {
  return `${getEnv().NEXT_PUBLIC_APP_URL}/api/auth/callback`;
}
