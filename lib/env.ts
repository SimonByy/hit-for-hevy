import "server-only";
import { z } from "zod";

const base64 = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/, "must be base64");

const envSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  HEVY_CLIENT_ID: z.string().min(1),
  HEVY_CLIENT_SECRET: z.string().min(1),
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  TOKEN_ENCRYPTION_KEY: base64.refine(
    (value) => Buffer.from(value, "base64").length === 32,
    "must decode to exactly 32 bytes",
  ),
  SESSION_SECRET: base64.refine(
    (value) => Buffer.from(value, "base64").length >= 32,
    "must decode to at least 32 bytes",
  ),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Parses and caches the environment on first call. Throws if a variable is missing or invalid. */
export function getEnv(): Env {
  if (!cached) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const names = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
      throw new Error(`Invalid or missing environment variables: ${names}`);
    }
    cached = result.data;
  }
  return cached;
}
