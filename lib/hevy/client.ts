import "server-only";
import type { HevySet } from "@/lib/routine";
import { decryptToken, encryptToken } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { getEnv } from "@/lib/env";
import {
  HevyApiError,
  HevyAuthError,
  HevyDisconnectedError,
  HevyRateLimitError,
} from "@/lib/hevy/errors";
import { refreshTokens } from "@/lib/hevy/oauth";

const API_BASE = "https://api.hevyapp.com";
const FRESH_MARGIN_MS = 60_000;
const LOCK_MS = 30_000;
const POLL_INTERVAL_MS = 500;
/** Wait as long as the lock can last: Hevy sometimes takes more than 5 seconds for a new token. */
const POLL_ATTEMPTS = LOCK_MS / POLL_INTERVAL_MS;
const PAGE_SIZE = 10;
const SAVE_ATTEMPTS = 3;
const TIMEOUT_MS = 10_000;

type UserRow = {
  access_token_enc: string;
  refresh_token_enc: string;
  access_expires_at: string;
  refresh_lock_until: string | null;
};

export type RoutineFolder = { id: number; title: string };
export type Routine = {
  id: string;
  title: string;
  folder_id: number | null;
  exercises: { title: string; sets: number }[];
};

function encryptionKey(): Buffer {
  return Buffer.from(getEnv().TOKEN_ENCRYPTION_KEY, "base64");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadUser(userId: string): Promise<UserRow> {
  const { data, error } = await getDb()
    .from("users")
    .select("access_token_enc, refresh_token_enc, access_expires_at, refresh_lock_until")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    throw new Error("Could not load user");
  }
  if (!data) {
    throw new HevyDisconnectedError("User not found");
  }
  return data as UserRow;
}

/** True when the stored access token can be used: not near expiry and not the rejected token. */
function usableToken(row: UserRow, rejected?: string): string | null {
  if (Date.parse(row.access_expires_at) <= Date.now() + FRESH_MARGIN_MS) {
    return null;
  }
  const token = decryptToken(row.access_token_enc, encryptionKey());
  return token === rejected ? null : token;
}

async function releaseLock(userId: string): Promise<void> {
  await getDb().from("users").update({ refresh_lock_until: null }).eq("id", userId);
}

/** Refreshes the tokens while holding the per-user lock. Saves the new tokens before returning. */
async function saveTokens(userId: string, update: Record<string, string | null>): Promise<void> {
  // The old refresh token is already used up: losing the new one forces a reconnect. Retry hard.
  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const { error } = await getDb().from("users").update(update).eq("id", userId);
    if (!error) return;
    await sleep(250 * 2 ** attempt);
  }
  console.error("Could not save refreshed Hevy tokens", { userId });
  throw new Error("Could not save refreshed tokens");
}

async function refreshWithLock(userId: string, rejected?: string, depth = 0): Promise<string> {
  const now = new Date();
  const lockUntil = new Date(now.getTime() + LOCK_MS);
  const { data, error } = await getDb()
    .from("users")
    .update({ refresh_lock_until: lockUntil.toISOString() })
    .eq("id", userId)
    .or(`refresh_lock_until.is.null,refresh_lock_until.lt.${now.toISOString()}`)
    .select("access_token_enc, refresh_token_enc, access_expires_at");

  if (error) {
    throw new Error("Could not lock user for token refresh");
  }
  if (!data || data.length === 0) {
    return waitForOtherRefresh(userId, rejected, depth);
  }

  const locked = data[0] as Pick<UserRow, "access_token_enc" | "refresh_token_enc" | "access_expires_at">;
  // Another request may have finished a refresh between our read and our lock.
  const already = usableToken({ ...locked, refresh_lock_until: lockUntil.toISOString() }, rejected);
  if (already) {
    await releaseLock(userId);
    return already;
  }

  let saved = false;
  try {
    const key = encryptionKey();
    const refreshToken = decryptToken(locked.refresh_token_enc, key);
    const tokens = await refreshTokens({
      refreshToken,
      clientId: getEnv().HEVY_CLIENT_ID,
      clientSecret: getEnv().HEVY_CLIENT_SECRET,
    });
    // From here on the old refresh token is spent. Keep the lock until the new one is stored.
    saved = true;
    await saveTokens(userId, {
      access_token_enc: encryptToken(tokens.accessToken, key),
      refresh_token_enc: encryptToken(tokens.refreshToken, key),
      access_expires_at: new Date(Date.now() + tokens.expiresIn * 1000).toISOString(),
      refresh_lock_until: null,
      updated_at: new Date().toISOString(),
    });
    return tokens.accessToken;
  } catch (e) {
    if (e instanceof HevyAuthError) {
      throw new HevyDisconnectedError();
    }
    throw e;
  } finally {
    if (!saved) {
      await releaseLock(userId).catch(() => undefined);
    }
  }
}

/** Another request holds the lock. Poll until it stores a fresh token. */
async function waitForOtherRefresh(userId: string, rejected: string | undefined, depth: number): Promise<string> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    await sleep(POLL_INTERVAL_MS);
    const row = await loadUser(userId);
    const token = usableToken(row, rejected);
    if (token) {
      return token;
    }
    // The other request gave up without a new token: try once ourselves so the real outcome
    // (a working token or a disconnect) reaches the user instead of a timeout.
    const lockFree = row.refresh_lock_until === null || Date.parse(row.refresh_lock_until) < Date.now();
    if (lockFree && depth === 0) {
      return refreshWithLock(userId, rejected, 1);
    }
  }
  throw new Error("Timed out waiting for a token refresh");
}

/** Returns a usable access token for the user, refreshing it when needed. */
export async function getAccessToken(userId: string, rejected?: string): Promise<string> {
  const row = await loadUser(userId);
  const token = usableToken(row, rejected);
  if (token) {
    return token;
  }
  return refreshWithLock(userId, rejected);
}

/** Calls the Hevy API as the user. One retry after a 401, no retry on 429. */
export async function hevyFetch<T>(userId: string, path: string, init?: RequestInit): Promise<T> {
  const send = async (token: string) => {
    try {
      return await request(token);
    } catch (e) {
      // No answer in time, or no connection at all.
      throw new HevyApiError(504, e instanceof Error ? e.name : "");
    }
  };
  const request = (token: string) =>
    fetch(`${API_BASE}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...init,
      headers: { ...(init?.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}`, Accept: "application/json" },
    });

  let token = await getAccessToken(userId);
  let response = await send(token);
  if (response.status === 401) {
    token = await getAccessToken(userId, token);
    response = await send(token);
    if (response.status === 401) {
      throw new HevyDisconnectedError();
    }
  }
  if (response.status === 429) {
    throw new HevyRateLimitError();
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new HevyApiError(response.status, text);
  }
  try {
    return (await response.json()) as T;
  } catch {
    // A maintenance page instead of data.
    throw new HevyApiError(502, "not json");
  }
}

/** Fetches every page of a paginated list endpoint. A 404 after page 1 ends the list. */
async function listAllPages<TItem, TResponse extends { page_count: number }>(
  userId: string,
  path: string,
  pick: (response: TResponse) => TItem[],
): Promise<TItem[]> {
  const items: TItem[] = [];
  let page = 1;
  for (;;) {
    let response: TResponse;
    try {
      response = await hevyFetch<TResponse>(userId, `${path}?page=${page}&pageSize=${PAGE_SIZE}`);
    } catch (e) {
      if (e instanceof HevyApiError && e.status === 404 && page > 1) {
        break;
      }
      throw e;
    }
    const batch = pick(response);
    items.push(...batch);
    if (batch.length === 0 || page >= response.page_count) {
      break;
    }
    page += 1;
  }
  return items;
}

export async function listRoutineFolders(userId: string): Promise<RoutineFolder[]> {
  const folders = await listAllPages<{ id: number; title: string }, { page_count: number; routine_folders: { id: number; title: string }[] }>(
    userId,
    "/v1/routine_folders",
    (response) => response.routine_folders ?? [],
  );
  return folders.map((folder) => ({ id: folder.id, title: folder.title }));
}

type FoundRoutine = {
  id: string;
  title: string;
  folder_id?: number | null;
  exercises?: { title: string; exercise_template_id: string; sets?: HevySet[] }[];
};

/** Every routine as Hevy gives it, with its exercises and sets. */
export function listAllRoutines(userId: string): Promise<FoundRoutine[]> {
  return listAllPages<FoundRoutine, { page_count: number; routines: FoundRoutine[] }>(userId, "/v1/routines", (response) => response.routines ?? []);
}

export async function listRoutines(userId: string): Promise<Routine[]> {
  return (await listAllRoutines(userId)).map((routine) => ({
    id: routine.id,
    title: routine.title,
    folder_id: routine.folder_id ?? null,
    exercises: (routine.exercises ?? []).map((exercise) => ({ title: exercise.title, sets: (exercise.sets ?? []).length })),
  }));
}
