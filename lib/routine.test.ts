import { describe, expect, it } from "vitest";
import {
  buildPutBody,
  kindFromTemplateType,
  notesOf,
  planFromExercise,
  rangeOfSets,
  readHistory,
  routineShape,
  sameNotes,
  sameShape,
  sessionsAtPlace,
  sessionsFromHistory,
  takesRepRange,
  type HevyExercise,
  type HevyHistoryEntry,
  type HevyRoutine,
} from "@/lib/routine";

const exercise: HevyExercise = {
  index: 0,
  title: "Bench Press",
  exercise_template_id: "TPL-1",
  superset_id: null,
  rest_seconds: 90,
  notes: "old deprecated note",
  pinned_notes: [
    { id: "p-1", content: "seat 4", created_at: "2026-12-01T10:00:00Z" },
    { id: "p-2", content: "Set 1: 86 x 6 | 🎯 86 x 7", created_at: "2026-12-02T10:00:00Z" },
  ],
  sets: [
    { index: 0, type: "warmup", weight_kg: 40, reps: 5, distance_meters: null, duration_seconds: null, custom_metric: null, rep_range: null },
    { index: 1, type: "normal", weight_kg: 86, reps: 6, distance_meters: null, duration_seconds: null, custom_metric: null, rep_range: { start: 6, end: 10 } },
    { index: 2, type: "normal", weight_kg: 86, reps: 6, distance_meters: null, duration_seconds: null, custom_metric: null, rep_range: { start: null, end: null } },
  ],
};

const squat: HevyExercise = {
  index: 1,
  title: "Squat",
  exercise_template_id: "TPL-2",
  superset_id: 3,
  rest_seconds: 120,
  pinned_notes: [],
  sets: [
    { index: 0, type: "normal", weight_kg: 100, reps: 5, distance_meters: null, duration_seconds: null, custom_metric: null, rep_range: null },
  ],
};

const routine: HevyRoutine = {
  id: "R-1",
  title: "Legs",
  folder_id: 42,
  notes: "Warm up well",
  exercises: [exercise, squat],
};

describe("kindFromTemplateType", () => {
  it("maps weight and reps-only types", () => {
    expect(kindFromTemplateType("weight_reps", false)).toBe("weight");
    expect(kindFromTemplateType("reps_only", false)).toBe("reps");
  });

  it("maps bodyweight by whether the history has weight", () => {
    expect(kindFromTemplateType("bodyweight_reps", true)).toBe("weight");
    expect(kindFromTemplateType("bodyweight_reps", false)).toBe("reps");
    expect(kindFromTemplateType("bodyweight_weighted", true)).toBe("weight");
    expect(kindFromTemplateType("bodyweight_weighted", false)).toBe("reps");
  });

  it("reads 0 kg and no weight on a bodyweight exercise as only yourself", () => {
    const set = (weight_kg: number | null) =>
      ({ workout_id: "w", workout_start_time: "2026-12-01T10:00:00Z", set_type: "normal", weight_kg, reps: 8 }) as HevyHistoryEntry;
    const extra = readHistory("bodyweight_weighted", [set(null), set(0), set(10)]);
    expect(extra.kind).toBe("weight");
    expect(extra.entries.map((e) => e.weight_kg)).toEqual([0, 0, 10]);
    const none = readHistory("bodyweight_weighted", [set(null), set(0)]);
    expect(none.kind).toBe("reps");
    expect(none.entries.map((e) => e.weight_kg)).toEqual([null, null]);
    expect(readHistory("weight_reps", [set(0)]).entries[0]?.weight_kg).toBe(0);
    expect(readHistory("bodyweight_assisted", [set(30)]).kind).toBe("skip");
  });

  it("skips assisted, duration, distance and unknown types", () => {
    for (const type of ["bodyweight_assisted", "bodyweight_assisted_reps", "steps_duration", "duration", "weight_duration", "distance_duration", "short_distance_weight", "something_new"]) {
      expect(kindFromTemplateType(type, true)).toBe("skip");
    }
  });
});

describe("planFromExercise", () => {
  it("keeps set types in order and normalizes rep ranges", () => {
    expect(planFromExercise(exercise)).toEqual([
      { type: "warmup", repRange: null },
      { type: "normal", repRange: { start: 6, end: 10 } },
      { type: "normal", repRange: null },
    ]);
  });

  it("treats a rep range with missing bounds as a range with nulls", () => {
    const partial: HevyExercise = {
      ...squat,
      sets: [{ ...squat.sets[0]!, rep_range: { start: 8, end: undefined as unknown as null } }],
    };
    expect(planFromExercise(partial)).toEqual([{ type: "normal", repRange: { start: 8, end: null } }]);
  });
});

describe("sessionsFromHistory", () => {
  const entry = (workoutId: string, start: string, setType: HevyHistoryEntry["set_type"], reps: number): HevyHistoryEntry => ({
    workout_id: workoutId,
    workout_start_time: start,
    set_type: setType,
    weight_kg: 80,
    reps,
  });

  it("groups by workout, keeps the order of first appearance and the set order", () => {
    const sessions = sessionsFromHistory([
      entry("W2", "2026-12-15T18:00:00Z", "warmup", 5),
      entry("W2", "2026-12-15T18:00:00Z", "normal", 8),
      entry("W2", "2026-12-15T18:00:00Z", "normal", 7),
      entry("W1", "2026-12-08T18:00:00Z", "normal", 9),
    ]);
    expect(sessions.map((s) => s.workoutId)).toEqual(["W2", "W1"]);
    expect(sessions[0]!.sets.map((s) => [s.type, s.reps])).toEqual([
      ["warmup", 5],
      ["normal", 8],
      ["normal", 7],
    ]);
    expect(sessions[0]!.startTime).toBe("2026-12-15T18:00:00Z");
    expect(sessions[0]!.badNight).toBe(false);
  });

  it("marks a session as a bad night when its local date is listed", () => {
    // 23:30 UTC on 2026-12-15 is already 2026-12-16 in Brussels.
    const entries = [entry("W3", "2026-12-15T23:30:00Z", "normal", 6)];
    expect(sessionsFromHistory(entries, new Set(["2026-12-16"]), "Europe/Brussels")[0]!.badNight).toBe(true);
    expect(sessionsFromHistory(entries, new Set(["2026-12-15"]), "Europe/Brussels")[0]!.badNight).toBe(false);
    expect(sessionsFromHistory(entries, new Set(["2026-12-15"]), "UTC")[0]!.badNight).toBe(true);
  });

  it("returns no sessions for an empty history", () => {
    expect(sessionsFromHistory([])).toEqual([]);
  });
});

describe("notesOf", () => {
  it("returns the pinned note contents per exercise", () => {
    expect(notesOf(routine)).toEqual([["seat 4", "Set 1: 86 x 6 | 🎯 86 x 7"], []]);
  });
});

describe("routineShape", () => {
  it("ignores pinned note ids and timestamps, and the deprecated exercise notes", () => {
    const copy: HevyRoutine = {
      ...routine,
      exercises: [
        { ...exercise, pinned_notes: [{ content: "seat 4" }, { content: "Set 1: 86 x 6 | 🎯 86 x 7" }], notes: null },
        squat,
      ],
    };
    expect(routineShape(copy)).toEqual(routineShape(routine));
  });

  it("normalizes an absent or empty rep range to null and keeps a real one", () => {
    const shape = routineShape(routine);
    expect(shape.exercises[0]!.sets.map((s) => s.rep_range)).toEqual([null, { start: 6, end: 10 }, null]);
  });

  it("differs when a set weight changes", () => {
    const changed: HevyRoutine = {
      ...routine,
      exercises: [{ ...exercise, sets: [exercise.sets[0]!, { ...exercise.sets[1]!, weight_kg: 87 }, exercise.sets[2]!] }, squat],
    };
    expect(sameShape(routineShape(changed), routineShape(routine))).toBe(false);
  });

  it("includes the routine title, folder and routine notes", () => {
    expect(sameShape(routineShape({ ...routine, folder_id: null }), routineShape(routine))).toBe(false);
    expect(sameShape(routineShape({ ...routine, title: "Legs B" }), routineShape(routine))).toBe(false);
    expect(sameShape(routineShape({ ...routine, notes: null }), routineShape({ ...routine, notes: "" }))).toBe(true);
  });
});

describe("buildPutBody", () => {
  const body = buildPutBody(routine, [["seat 4", "new target"], ["hold"]]);

  it("keeps the folder, title, routine notes and the superset and rest values", () => {
    expect(body.routine.title).toBe("Legs");
    expect(body.routine.folder_id).toBe(42);
    expect(body.routine.notes).toBe("Warm up well");
    expect(body.routine.exercises[1]).toMatchObject({ exercise_template_id: "TPL-2", superset_id: 3, rest_seconds: 120 });
  });

  it("keeps a null folder as null", () => {
    expect(buildPutBody({ ...routine, folder_id: null }, notesOf(routine)).routine.folder_id).toBeNull();
  });

  it("omits rep_range when it is null and keeps it when it has a value", () => {
    const sets = body.routine.exercises[0]!.sets;
    expect("rep_range" in sets[0]!).toBe(false);
    expect("rep_range" in sets[1]!).toBe(true);
    expect(sets[1]!.rep_range).toEqual({ start: 6, end: 10 });
    expect("rep_range" in sets[2]!).toBe(false);
    expect("rep_range" in body.routine.exercises[1]!.sets[0]!).toBe(false);
  });

  it("uses the given notes per exercise and never sends the deprecated exercise notes", () => {
    expect(body.routine.exercises[0]!.pinned_notes).toEqual([{ content: "seat 4" }, { content: "new target" }]);
    expect(body.routine.exercises[1]!.pinned_notes).toEqual([{ content: "hold" }]);
    expect(JSON.stringify(body)).not.toContain("old deprecated note");
    expect("notes" in body.routine.exercises[0]!).toBe(false);
  });

  it("sends an empty routine note when there is none", () => {
    expect(buildPutBody({ ...routine, notes: null }, []).routine.notes).toBe("");
  });

  it("sends an empty note list for an exercise without notes", () => {
    expect(buildPutBody(routine, []).routine.exercises[0]!.pinned_notes).toEqual([]);
  });

  it("round-trips: a PUT body read back as a routine has the same shape and notes", () => {
    const putSets = body.routine.exercises.map((ex) => ({
      exercise_template_id: ex.exercise_template_id,
      superset_id: ex.superset_id,
      rest_seconds: ex.rest_seconds,
      pinned_notes: ex.pinned_notes.map((note, i) => ({ id: `new-${i}`, content: note.content, created_at: "2026-12-17T10:00:00Z" })),
      sets: ex.sets.map((set, i) => ({ index: i, ...set, rep_range: set.rep_range ?? null })),
    }));
    const readBack: HevyRoutine = {
      id: "R-1",
      title: body.routine.title,
      folder_id: body.routine.folder_id,
      notes: body.routine.notes,
      exercises: putSets.map((ex, i) => ({
        index: i,
        title: routine.exercises[i]!.title,
        notes: null,
        ...ex,
      })) as HevyExercise[],
    };
    expect(sameShape(routineShape(readBack), routineShape(routine))).toBe(true);
    expect(sameNotes(notesOf(readBack), [["seat 4", "new target"], ["hold"]])).toBe(true);
  });
});

describe("sameNotes", () => {
  it("compares per-exercise lists deeply", () => {
    expect(sameNotes([["a"], []], [["a"], []])).toBe(true);
    expect(sameNotes([["a"], []], [["a", "b"], []])).toBe(false);
    expect(sameNotes([["a"], []], [[], ["a"]])).toBe(false);
    expect(sameNotes([], [[]])).toBe(false);
  });
});

describe("rep range of an exercise", () => {
  it("is the one of the first work set with a whole range", () => {
    const range = (start: number | null, end: number | null) => ({ start, end });
    expect(rangeOfSets([{ type: "warmup", rep_range: range(3, 5) }, { type: "normal", rep_range: range(8, null) }, { type: "normal", rep_range: range(6, 9) }])).toEqual({ min: 6, max: 9 });
    expect(rangeOfSets([{ type: "normal", rep_range: null }, { type: "normal" }])).toBeNull();
  });

  it("matters only where weight can go up", () => {
    for (const type of ["weight_reps", "bodyweight_weighted", "bodyweight_reps"]) expect(takesRepRange(type, [])).toBe(true);
    for (const type of ["reps_only", "duration", "bodyweight_assisted"]) expect(takesRepRange(type, [])).toBe(false);
    expect(takesRepRange(undefined, [{ duration_seconds: 60, distance_meters: null }])).toBe(false);
    expect(takesRepRange(undefined, [{ duration_seconds: null, distance_meters: null }])).toBe(true);
  });
});

describe("the same exercise twice in a routine", () => {
  const sets = (count: number) => Array.from({ length: count }, (_, index) => ({ ...squat.sets[0]!, index, type: "normal" as const }));
  const first = { ...squat, sets: sets(3) };
  const second = { ...squat, sets: sets(1) };
  const twice = { ...routine, exercises: [first, exercise, second] };
  const done = (...kg: number[]) => [
    { workoutId: "w", startTime: "2026-12-20T10:00:00Z", badNight: false, sets: kg.map((weightKg) => ({ type: "normal" as const, weightKg, reps: 8 })) },
  ];
  const logged = (...counts: number[]) => [
    { id: "w", start_time: "2026-12-20T10:00:00Z", exercises: counts.map((count) => ({ title: "x", exercise_template_id: squat.exercise_template_id, sets: sets(count) })) },
  ];
  const kgOf = (ex: HevyExercise, sessions: ReturnType<typeof done>, workouts: ReturnType<typeof logged> = []) =>
    sessionsAtPlace(sessions, twice, ex, workouts)[0]?.sets.map((set) => set.weightKg);

  it("gives each place its own sets when fewer or more were done than planned", () => {
    expect(kgOf(first, done(100, 100, 60), logged(2, 1))).toEqual([100, 100]);
    expect(kgOf(second, done(100, 100, 60), logged(2, 1))).toEqual([60]);
    expect(kgOf(second, done(100, 100, 100, 100, 60), logged(4, 1))).toEqual([60]);
  });
  it("counts the planned sets when the workout doesn't say it", () => {
    expect(kgOf(second, done(100, 100, 100, 60))).toEqual([60]);
    expect(kgOf(second, done(100, 100, 100, 60), logged(4))).toEqual([60]);
    expect(kgOf(second, done(100, 100, 100, 60), logged(3, 2))).toEqual([60]);
  });
  it("leaves an exercise that is in the routine once as it is", () => {
    const sessions = done(100, 60);
    expect(sessionsAtPlace(sessions, routine, squat, logged(1, 1))).toBe(sessions);
  });
});
