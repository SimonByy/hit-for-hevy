import type { SetTarget } from "./progression";

/** What a line starts with after its label: a target to hit, or a warm-up to get ready. */
const TARGET_EMOJI = "🎯";
const WARMUP_EMOJI = "🔥";

/** Lines from before 20 December 2026 ("Set 1: 86 x 6 | 🎯 86 x 7"). They can still be in someone's notes. */
const OLD_MARK = "| 🎯";
const OUR_LINE = /^\s*(Warm-up|Set|Failure|Drop)( \d+)?: (🎯|🔥) (\d+(\.\d+)? x \d+|\d+ reps)\s*$/u;

/** Whether HIT wrote this line of a note: exactly its own format, so "Set 1: 🎯 slow down" stays. */
export function isTargetLine(line: string): boolean {
  return OUR_LINE.test(line) || line.includes(OLD_MARK);
}

const LB_PER_KG = 2.2046226218;

/** Formats a weight for display. kg: up to 2 decimals; lb: kg converted, 1 decimal. */
export function formatWeight(kg: number, unit: "kg" | "lb"): string {
  const value = unit === "kg" ? Math.round(kg * 100) / 100 : Math.round(kg * LB_PER_KG * 10) / 10;
  return String(value);
}

function formatTarget(target: NonNullable<SetTarget["target"]>, unit: "kg" | "lb"): string {
  if (!target.weightKg) return `${target.reps} reps`;
  return `${formatWeight(target.weightKg, unit)} x ${target.reps}`;
}

/** One line for a set, e.g. "Set 1: 🎯 86 x 7". Hevy itself shows what you did last time. Null when the set has no target. */
export function formatLine(t: SetTarget, unit: "kg" | "lb"): string | null {
  if (!t.target) return null;
  return `${t.label}: ${t.type === "warmup" ? WARMUP_EMOJI : TARGET_EMOJI} ${formatTarget(t.target, unit)}`;
}

/** The full target note: one line per set with a target, joined by newlines. */
export function buildTargetNote(targets: SetTarget[], unit: "kg" | "lb"): string | null {
  const lines = targets.map((t) => formatLine(t, unit)).filter((line): line is string => line !== null);
  return lines.length > 0 ? lines.join("\n") : null;
}

/** Removes our target lines from every note; drops notes that end up empty. */
export function stripTargets(existing: string[]): string[] {
  const result: string[] = [];
  for (const note of existing) {
    const lines = note.split("\n");
    const kept = lines.filter((line) => !isTargetLine(line));
    if (kept.length === lines.length) {
      result.push(note);
      continue;
    }
    if (kept.join("\n").trim() === "") continue;
    result.push(kept.join("\n"));
  }
  return result;
}

/** Replaces our target lines with the new target note, which goes last. Idempotent. */
export function mergePinnedNotes(existing: string[], targetNote: string | null): string[] {
  const merged = stripTargets(existing);
  if (targetNote !== null) merged.push(targetNote);
  return merged;
}
