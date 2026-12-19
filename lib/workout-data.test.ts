import { describe, expect, it } from "vitest";
import { compactExercises, foldEvents, type HevyWorkout } from "@/lib/workout-data";

const workout = (id: string, title = "A"): HevyWorkout => ({ id, title, start_time: "2026-12-18T09:00:00Z" });

describe("compactExercises", () => {
  it("keeps only name, set type, weight and reps, in set order", () => {
    const raw = {
      ...workout("1"),
      description: "private",
      exercises: [
        {
          title: "Bench",
          exercise_template_id: "T",
          notes: "seat 4",
          sets: [
            { index: 1, type: "dropset", weight_kg: 60, reps: 8, rpe: 9 },
            { index: 0, type: "warmup", weight_kg: 40, reps: 5 },
            { index: 2, type: "normal", weight_kg: null, reps: null },
          ],
        },
      ],
    };
    expect(compactExercises(raw)).toEqual([{ id: "T", title: "Bench", sets: [["w", 40, 5], ["d", 60, 8], ["n", null, null]] }]);
  });
});

describe("foldEvents", () => {
  it("keeps the newest version and lets a deletion win", () => {
    const { updated, deleted } = foldEvents([
      { type: "updated", workout: { ...workout("1", "old"), updated_at: "2026-12-18T10:00:00Z" } },
      { type: "deleted", id: "2" },
      { type: "updated", workout: { ...workout("1", "new"), updated_at: "2026-12-18T11:00:00Z" } },
      { type: "updated", workout: { ...workout("1", "older"), updated_at: "2026-12-18T09:00:00Z" } },
      { type: "updated", workout: workout("2") },
    ]);
    expect(updated.map((w) => w.title)).toEqual(["new"]);
    expect(deleted).toEqual(["2"]);
  });
});
