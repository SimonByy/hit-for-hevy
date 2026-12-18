import type { SetTarget } from "./progression";

/** Marks the lines we own inside a pinned note. */
export const TARGET_MARK = "| 🎯";

const LB_PER_KG = 2.2046226218;

/** Formats a weight for display. kg: up to 2 decimals; lb: kg converted, 1 decimal. */
export function formatWeight(kg: number, unit: "kg" | "lb"): string {
  const value = unit === "kg" ? Math.round(kg * 100) / 100 : Math.round(kg * LB_PER_KG * 10) / 10;
  return String(value);
}

function formatBasis(t: SetTarget, unit: "kg" | "lb"): string {
  const basis = t.basis;
  if (!basis) return "–";
  if (basis.weightKg === null) return `${basis.reps} reps`;
  return `${formatWeight(basis.weightKg, unit)} x ${basis.reps}`;
}

function formatTarget(target: NonNullable<SetTarget["target"]>, unit: "kg" | "lb"): string {
  if (target.weightKg === null) return `${target.reps} reps`;
  return `${formatWeight(target.weightKg, unit)} x ${target.reps}`;
}

/** One line for a set, e.g. "Set 1: 86 x 6 | 🎯 86 x 7". Null when the set has no target. */
export function formatLine(t: SetTarget, unit: "kg" | "lb"): string | null {
  if (!t.target) return null;
  return `${t.label}: ${formatBasis(t, unit)} ${TARGET_MARK} ${formatTarget(t.target, unit)}`;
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
    if (!note.includes(TARGET_MARK)) {
      result.push(note);
      continue;
    }
    const kept = note.split("\n").filter((line) => !line.includes(TARGET_MARK));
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
