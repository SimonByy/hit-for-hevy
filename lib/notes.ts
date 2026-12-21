import type { SetTarget } from "./progression";

/** In a style, 🎯 becomes 🔥 on a warm-up: something to get ready with, not to hit. */
const TARGET_EMOJI = "🎯";
const WARMUP_EMOJI = "🔥";

/**
 * How a line looks. {set} becomes "Set 1", "Failure" or "Warm-up", {goal} becomes "82 x 6". People can also write
 * "Set {set}": that doesn't give "Set Set 1".
 */
export const DEFAULT_STYLE = "{set}: 🎯 {goal}";
export const STYLE_PRESETS = [DEFAULT_STYLE, "🎯 {goal}", "{set}: {goal}", "{set} → {goal}"] as const;
export const MAX_STYLE = 60;
const SET_MARK = /(?:\bset )?\{set\}/gi;

/**
 * Whether a style can be used: one line, with the goal in it exactly once and the set at most once. Not the goal
 * alone: then HIT could not tell its own line from someone's "10 reps".
 */
export function isStyle(style: string): boolean {
  return (
    style.trim() === style &&
    [...style].length <= MAX_STYLE &&
    !/[\p{Cc}\u2028\u2029]/u.test(style) &&
    style.split("{goal}").length === 2 &&
    style.split("{set}").length <= 2 &&
    style.replace("{goal}", "").trim() !== ""
  );
}

const SET_PATTERN = "(?:Warm-up|Set|Failure|Drop)(?: \\d+)?";
const GOAL_PATTERN = "(?:\\d+(?:\\.\\d+)? x \\d+|\\d+ reps)";
/** Lines from before 20 December 2026 ("Set 1: 86 x 6 | 🎯 86 x 7"). They can still be in someone's notes. */
const OLD_LINE = new RegExp(`^\\s*${SET_PATTERN}: (?:${GOAL_PATTERN}|–) \\| 🎯 ${GOAL_PATTERN}\\s*$`, "u");

/** Matches exactly the lines a style makes. */
function patternOf(style: string): RegExp {
  const source = style
    .replace(SET_MARK, "\u0001")
    .replace("{goal}", "\u0002")
    .replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
    .replaceAll(TARGET_EMOJI, `(?:${TARGET_EMOJI}|${WARMUP_EMOJI})`)
    .replace("\u0001", SET_PATTERN)
    .replace("\u0002", GOAL_PATTERN);
  return new RegExp(`^\\s*${source}\\s*$`, "u");
}

/**
 * Whether HIT wrote this line of a note: exactly the format of the standard style or of one HIT wrote with before,
 * so "Set 1: 🎯 slow down" stays.
 */
export function isTargetLine(line: string, used: readonly string[] = []): boolean {
  return OLD_LINE.test(line) || [DEFAULT_STYLE, ...used].some((style) => patternOf(style).test(line));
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
export function formatLine(t: Pick<SetTarget, "type" | "label" | "target"> & Partial<SetTarget>, unit: "kg" | "lb", style: string = DEFAULT_STYLE): string | null {
  if (!t.target) return null;
  const goal = formatTarget(t.target, unit);
  const look = t.type === "warmup" ? style.replaceAll(TARGET_EMOJI, WARMUP_EMOJI) : style;
  return look.replace(SET_MARK, () => t.label).replace("{goal}", () => goal);
}

/** The full target note: one line per set with a target, joined by newlines. */
export function buildTargetNote(targets: SetTarget[], unit: "kg" | "lb", style: string = DEFAULT_STYLE): string | null {
  const lines = targets.map((t) => formatLine(t, unit, style)).filter((line): line is string => line !== null);
  return lines.length > 0 ? lines.join("\n") : null;
}

/** Removes our target lines from every note; drops notes that end up empty. */
export function stripTargets(existing: string[], used: readonly string[] = []): string[] {
  const result: string[] = [];
  for (const note of existing) {
    const lines = note.split("\n");
    const kept = lines.filter((line) => !isTargetLine(line, used));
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
export function mergePinnedNotes(existing: string[], targetNote: string | null, used: readonly string[] = []): string[] {
  const merged = stripTargets(existing, used);
  if (targetNote !== null) merged.push(targetNote);
  return merged;
}
