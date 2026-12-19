import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";

/**
 * React remembers equal GET requests while one page renders. For the database that is wrong: after a write, or
 * while waiting for another request to store a new Hevy token, the same question must get a new answer. A
 * request with a signal is never remembered.
 */
const freshFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: init?.signal ?? new AbortController().signal });

let client: SupabaseClient | undefined;

/** Returns a cached Supabase client that uses the service role key. Server-side only. */
export function getDb(): SupabaseClient {
  if (!client) {
    const env = getEnv();
    client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      global: { fetch: freshFetch },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
