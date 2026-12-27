"use client";

import { useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "@/lib/client-api";
import { changeFilters, DEFAULT_FILTERS, parseFilters, type FilterChange, type Filters } from "@/lib/progress-filters";
import { muscleOf } from "@/lib/stats";
import type { ProgressData, SyncStep } from "@/lib/workouts-server";

/** Shared by Progress, Muscles and Goals: the data is loaded once, and all tabs see a change at the same time. */
export type ProgressState = {
  data: ProgressData | null;
  /** Milliseconds the clock of the server is ahead of the one of this device. */
  clockOffset: number;
  /** Share of the first import that is in, 0 to 1. Null once everything is loaded. */
  importing: number | null;
  error: { code: string; message: string } | null;
};

const EMPTY: ProgressState = { data: null, clockOffset: 0, importing: null, error: null };
const CHECK_EVERY_MS = 60_000;
const BUSY_WAIT_MS = 2000;

let state: ProgressState = EMPTY;
let running = false;
let checkedAt = 0;
const listeners = new Set<() => void>();

function set(next: Partial<ProgressState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reads the stored data again, for example after saving a goal. Returns false when that failed. */
export async function reloadProgress(): Promise<boolean> {
  const result = await apiRequest<ProgressData>("/api/progress");
  if (result.ok) set({ data: result.data, clockOffset: Date.parse(result.data.now) - Date.now() });
  else set({ error: { code: result.code, message: result.message } });
  return result.ok;
}

/** Shows what is stored, then asks Hevy for the rest in steps. */
export async function refreshProgress(force = false): Promise<void> {
  if (running || (!force && Date.now() - checkedAt < CHECK_EVERY_MS)) return;
  running = true;
  set({ error: null });
  try {
    if (state.data === null && !(await reloadProgress())) return;
    for (;;) {
      const step = await apiRequest<SyncStep>("/api/progress/sync", { method: "POST" });
      if (!step.ok) {
        set({ error: { code: step.code, message: step.message } });
        return;
      }
      const { done, changed, pages, pageCount } = step.data;
      set({ importing: done ? null : pageCount ? pages / pageCount : 0 });
      if (done) {
        checkedAt = Date.now();
        if (changed || state.data?.workouts.length === 0) await reloadProgress();
        return;
      }
      // Nothing new and not done: another screen is loading the same history.
      if (!changed) await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
    }
  } finally {
    running = false;
    if (state.error !== null) set({ importing: null });
  }
}

export function useProgress(): ProgressState {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
  useEffect(() => {
    // Runs again each time the tab is opened; a recent check is skipped.
    void refreshProgress();
  }, []);
  return current;
}

/** The 2: filters from before Strength was the first choice are left behind, they all start on est. 1RM. */
export const FILTER_KEY = "hit_progress_filters_2";
let filters: Filters | null = null;

function currentFilters(): Filters {
  if (filters === null) {
    try {
      filters = parseFilters(window.localStorage.getItem(FILTER_KEY));
    } catch {
      filters = DEFAULT_FILTERS;
    }
  }
  return filters;
}

const groupOf = (id: string) => {
  const info = state.data?.exercises[id];
  return info ? muscleOf(info.muscle) : null;
};

/** Applies filter changes and remembers them, also after closing the app. */
export function updateFilters(...changes: FilterChange[]): void {
  filters = changes.reduce((now, change) => changeFilters(now, change, groupOf), currentFilters());
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify(filters));
  } catch {
    // Still remembered while the app is open.
  }
  listeners.forEach((listener) => listener());
}

export function useFilters(): Filters {
  return useSyncExternalStore(subscribe, currentFilters, () => DEFAULT_FILTERS);
}
