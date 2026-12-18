import "server-only";
import { redirect } from "next/navigation";
import type { ScheduleDay } from "@/lib/schedule";
import { getDb } from "@/lib/db";
import { getSessionUserId } from "@/lib/session-server";

import type { Goal } from "@/lib/viewer-types";

export type { Goal };

/** The signed-in user, with the settings the screens need. Read on the server only. */
export type Viewer = {
  userId: string;
  hevyUsername: string | null;
  timezone: string;
  onboarded: boolean;
  settings: {
    goal: Goal | null;
    unit: "kg" | "lb";
    rep_min: number;
    rep_max: number;
    weight_step_kg: number;
    folder_id: number | null;
    folder_title: string | null;
  };
};

/** Returns the viewer, or null when there is no session or the user no longer exists. */
export async function loadViewer(): Promise<Viewer | null> {
  const userId = await getSessionUserId();
  if (!userId) {
    return null;
  }
  const db = getDb();
  const { data: user, error: userError } = await db
    .from("users")
    .select("hevy_username, timezone")
    .eq("id", userId)
    .maybeSingle();
  if (userError) {
    throw new Error("Could not load user");
  }
  if (!user) {
    return null;
  }

  const { data: settings, error: settingsError } = await db
    .from("settings")
    .select("goal, unit, rep_min, rep_max, weight_step_kg, folder_id, folder_title, onboarded_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (settingsError) {
    throw new Error("Could not load settings");
  }
  if (!settings) {
    return null;
  }

  return {
    userId,
    hevyUsername: user.hevy_username,
    timezone: user.timezone,
    onboarded: settings.onboarded_at !== null,
    settings: {
      goal: settings.goal,
      unit: settings.unit,
      rep_min: settings.rep_min,
      rep_max: settings.rep_max,
      weight_step_kg: Number(settings.weight_step_kg),
      folder_id: settings.folder_id === null ? null : Number(settings.folder_id),
      folder_title: settings.folder_title,
    },
  };
}

/** Viewer for pages that need a session. Redirects to /welcome without one. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await loadViewer();
  if (!viewer) {
    redirect("/welcome");
  }
  return viewer;
}

/** Viewer for the main screens. Redirects to /welcome without a session, to onboarding when not finished. */
export async function requireOnboardedViewer(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!viewer.onboarded) {
    redirect("/onboarding/goal");
  }
  return viewer;
}

/** The weekly schedule of the user. Rest days have no row. */
export async function loadSchedule(userId: string): Promise<ScheduleDay[]> {
  const { data, error } = await getDb()
    .from("weekly_schedule")
    .select("weekday, routine_id, routine_title")
    .eq("user_id", userId)
    .order("weekday", { ascending: true });
  if (error) {
    throw new Error("Could not load schedule");
  }
  return (data ?? []).map((row) => ({
    weekday: Number(row.weekday),
    routine_id: row.routine_id,
    routine_title: row.routine_title,
  }));
}
