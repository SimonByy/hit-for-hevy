import { describe, expect, it } from "vitest";
import { undoNotes, type BackupNote } from "@/lib/write-server";
import { stripTargets } from "@/lib/notes";
import type { HevyRoutine } from "@/lib/routine";

const T = "Set 1: 86 x 6 | 🎯 86 x 7";
const routine = (ids: string[]) => ({ exercises: ids.map((id, index) => ({ index, exercise_template_id: id })) }) as unknown as HevyRoutine;
const saved = (entries: [string, string[]][]): BackupNote[] => entries.map(([id, notes], index) => ({ index, exercise_template_id: id, pinned_notes: notes }));

describe("undoNotes", () => {
  const before = saved([["A", ["seat 4"]], ["B", []]]);
  const after = saved([["A", ["seat 4", T]], ["B", [T]]]);

  it("restores the notes exactly when nothing changed since the write", () => {
    expect(undoNotes(routine(["A", "B"]), [["seat 4", T], [T]], before, after)).toEqual([["seat 4"], []]);
  });

  it("keeps text the user added after the write and only removes our lines", () => {
    expect(undoNotes(routine(["A", "B"]), [["seat 5", T], [T]], before, after)).toEqual([["seat 5"], []]);
  });

  it("puts back our earlier target lines when the user edited their notes", () => {
    const olderTargets = saved([["A", ["seat 4", "Set 1: 80 x 6 | 🎯 80 x 7"]]]);
    const newer = saved([["A", ["seat 4", T]]]);
    expect(undoNotes(routine(["A"]), [["seat 5", T]], olderTargets, newer)).toEqual([["seat 5", "Set 1: 80 x 6 | 🎯 80 x 7"]]);
  });

  it("matches exercises by template id, so a moved exercise still gets restored", () => {
    expect(undoNotes(routine(["B", "A"]), [[T], ["seat 4", T]], before, after)).toEqual([[], ["seat 4"]]);
  });

  it("removes our lines from an exercise that was added after the write", () => {
    expect(undoNotes(routine(["A", "B", "C"]), [["seat 4", T], [T], ["x", T]], before, after)).toEqual([["seat 4"], [], ["x"]]);
  });
});

describe("stripTargets keeps user notes untouched", () => {
  it("keeps a whitespace-only note that has no target lines", () => {
    expect(stripTargets(["  ", "seat 4"])).toEqual(["  ", "seat 4"]);
  });
});
