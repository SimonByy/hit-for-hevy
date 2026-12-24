import { formatWeight } from "./notes";

export type SetType = "warmup" | "normal" | "failure" | "dropset";
export type ExerciseKind = "weight" | "reps" | "skip"; // reps = bodyweight (no weight), skip = duration/distance/assisted
export type RoughChoice = "none" | "match" | "train" | "ease"; // "match" = Match last time, "train" = Train as planned, "ease" = Ease back in after a break
export type HistSet = { type: SetType; weightKg: number | null; reps: number | null };
export type Session = { workoutId: string; startTime: string; sets: HistSet[]; badNight: boolean; eased?: boolean }; // sets in logged order
export type PlanSet = { type: SetType; repRange: { start: number | null; end: number | null } | null };
export type RepRange = { min: number; max: number };
export type Ctx = {
  defaultRepRange: RepRange;
  customRepRange?: RepRange; // the user's own range for this exercise, before the one of the routine
  stepKg: number; // weight step for this exercise
  kind: ExerciseKind;
  choice: RoughChoice;
  layoffDays?: number; // with "ease": days since this routine
  badNightsInARow: number; // consecutive bad nights ending last night (0 if no data)
  unit?: "kg" | "lb"; // display unit for explanations (targets are always stored in kg)
};
export type Reason =
  | "match_choice" | "two_bad_nights" | "bad_night_failure"
  | "top_of_range" | "plus_one" | "one_off" | "ease" | "after_break"
  | "warmup" | "drop" | "no_history" | "skipped_kind" | "extra_warmup" | "own_warmup";
export type SetTarget = {
  type: SetType;
  label: string; // "Warm-up", "Warm-up 1", "Set 1", "Failure", "Drop 2"...
  basis: { weightKg: number | null; reps: number } | null; // left side of the note
  target: { weightKg: number | null; reps: number } | null; // null = no target, nothing written for this set
  reason: Reason;
  detail?: { average?: number; lastReps?: number; range?: { min: number; max: number } }; // for the explanation sheet
  edited?: boolean; // the user changed this target by hand before Add to Hevy
};

type Target = NonNullable<SetTarget["target"]>;
type Basis = NonNullable<SetTarget["basis"]>;

/** A matched set from one session, and when that was. */
type Hit = { weightKg: number | null; reps: number; at: number; eased: boolean };

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** Nearest multiple of step, ties up. */
export function roundToStep(value: number, step: number): number {
  return round3(Math.floor(value / step + 0.5) * step);
}

function sortOldestFirst(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
}

/** Matched sets per session (oldest first). Sessions without that set are skipped. */
function hitsFor(oldestFirst: Session[], type: SetType, occurrence: number): Hit[] {
  const hits: Hit[] = [];
  for (const session of oldestFirst) {
    const set = session.sets.filter((s) => s.type === type)[occurrence];
    // 0 reps is a failed try: nothing to repeat or to build on.
    if (set && set.reps !== null && set.reps > 0) {
      hits.push({ weightKg: set.weightKg, reps: set.reps, at: Date.parse(session.startTime), eased: session.eased ?? false });
    }
  }
  return hits;
}

type BasisInfo = { basis: Basis; detail?: { average: number; lastReps: number } };

/** Basis rule: the previous session, or the rounded average when it dropped 2+ reps below its peers. */
function basisOf(hits: Hit[]): BasisInfo | null {
  if (hits.length === 0) return null;
  const prev = hits[hits.length - 1];
  const sameWeight = hits.filter((h) => h.weightKg === prev.weightKg);
  if (sameWeight.length >= 3) {
    const last3 = sameWeight.slice(-3).map((h) => h.reps);
    const average = (last3[0] + last3[1] + last3[2]) / 3;
    if (prev.reps <= average - 2) {
      return {
        basis: { weightKg: prev.weightKg, reps: Math.round(average) },
        detail: { average, lastReps: prev.reps },
      };
    }
  }
  return { basis: { weightKg: prev.weightKg, reps: prev.reps } };
}

/** A lighter session this long after the one before is a fresh start, not a bad day. */
const ONE_OFF_DAYS = 21;
/** How many sessions back still say something about the usual weight. */
const RECENT_SESSIONS = 6;

/**
 * One lighter session doesn't change the level: the target goes back to the weight before it, with the average
 * reps of the last times at that weight. Only when that weight was the usual one (2 of the 3 sessions before were
 * heavier too). Lighter twice in a row is the new level.
 */
function backToUsual(hits: Hit[], maxReps: number): Target | null {
  const last = hits[hits.length - 1];
  const before = hits[hits.length - 2];
  if (!last?.weightKg || !before?.weightKg || last.weightKg >= before.weightKg) return null;
  if (last.at - before.at > ONE_OFF_DAYS * 86_400_000) return null;
  const heavier = hits.slice(-4, -1).filter((h) => (h.weightKg ?? 0) > (last.weightKg ?? 0));
  if (heavier.length < 2) return null;
  const reps = hits.slice(-RECENT_SESSIONS).filter((h) => h.weightKg === before.weightKg).slice(-3).map((h) => h.reps);
  return { weightKg: before.weightKg, reps: Math.min(maxReps, Math.round(reps.reduce((a, b) => a + b, 0) / reps.length)) };
}

/** From this many days on, strength is really lost: a bigger step down, and no jump back to the old weight. */
export const LONG_BREAK_DAYS = 42;
/** This many days without strength training is a break. */
export const BREAK_DAYS = 14;
const easePercent = (days: number) => (days >= LONG_BREAK_DAYS ? 20 : 10);

/** The lighter version of a set. When one weight step is already more than that, the reps go down instead. */
function eased(b: Basis, days: number, stepKg: number): Target {
  const share = 1 - easePercent(days) / 100;
  const weightKg = b.weightKg ? roundToStep(b.weightKg * share, stepKg) : 0;
  if (b.weightKg && weightKg > 0 && weightKg < b.weightKg) return { weightKg, reps: b.reps };
  return { weightKg: b.weightKg, reps: Math.max(1, Math.floor(b.reps * share)) };
}

/**
 * The session after an eased one: back to the level of before the break. Only when the eased target was reached,
 * and not after a long break. Only a day on which Ease back in counted: going lighter by choice is not a break.
 */
function backAfterBreak(hits: Hit[], stepKg: number): Target | null {
  const last = hits[hits.length - 1];
  const before = hits[hits.length - 2];
  if (!last || !before || !last.eased) return null;
  const days = Math.round((last.at - before.at) / 86_400_000);
  if (days < BREAK_DAYS || days >= LONG_BREAK_DAYS) return null;
  const [now, then] = [last.weightKg ?? 0, before.weightKg ?? 0];
  const easier = now < then ? true : now === then && last.reps < before.reps;
  const goal = eased(before, days, stepKg);
  if (!easier || now < (goal.weightKg ?? 0) - 0.06 || last.reps < goal.reps) return null;
  return { weightKg: before.weightKg, reps: before.reps };
}

function rangeOf(p: PlanSet, ctx: Ctx): { min: number; max: number } {
  if (ctx.customRepRange) return ctx.customRepRange;
  const r = p.repRange;
  if (r && r.start !== null && r.end !== null) return { min: r.start, max: r.end };
  return ctx.defaultRepRange;
}

/** Rules 1 to 4 for normal and failure sets. */
function workDecision(
  type: "normal" | "failure",
  info: BasisInfo,
  hits: Hit[],
  range: { min: number; max: number },
  ctx: Ctx,
): { target: Target; reason: Reason } {
  const b = info.basis;
  const keepBasis = (reason: Reason) => ({ target: { weightKg: b.weightKg, reps: b.reps }, reason });

  // Rule 0: back after a break
  if (ctx.choice === "ease") return { target: eased(b, ctx.layoffDays ?? BREAK_DAYS, ctx.stepKg), reason: "ease" };
  // Rule 1: rough-night choices
  if (ctx.choice === "match") return keepBasis("match_choice");
  if (ctx.choice !== "train") {
    if (type === "failure" && ctx.badNightsInARow >= 1) return keepBasis("bad_night_failure");
    if (type === "normal" && ctx.badNightsInARow >= 2) return keepBasis("two_bad_nights");
  }
  const old = backAfterBreak(hits, ctx.stepKg);
  if (old !== null) return { target: old, reason: "after_break" };
  // Rule 2: one lighter session, weight exercises only
  const usual = ctx.kind === "weight" ? backToUsual(hits, range.max) : null;
  if (usual !== null) return { target: usual, reason: "one_off" };
  // Rule 3: top of the range, weight exercises only
  if (ctx.kind === "weight" && b.weightKg !== null && b.reps >= range.max) {
    return {
      target: { weightKg: round3(b.weightKg + ctx.stepKg), reps: range.min },
      reason: "top_of_range",
    };
  }
  // Rule 4: one more rep
  return { target: { weightKg: b.weightKg, reps: b.reps + 1 }, reason: "plus_one" };
}

const WARMUP_NAMES: Record<SetType, string> = {
  warmup: "Warm-up",
  normal: "Set",
  failure: "Failure",
  dropset: "Drop",
};

/** Warm-up percentage and reps for warm-up number idx (0-based) of total. */
function warmupSpec(total: number, idx: number): { pct: number; reps: number } {
  if (total === 1) return { pct: 50, reps: 5 };
  if (total === 2) return idx === 0 ? { pct: 50, reps: 5 } : { pct: 70, reps: 3 };
  return [
    { pct: 40, reps: 6 },
    { pct: 60, reps: 4 },
    { pct: 80, reps: 2 },
  ][idx];
}

/**
 * One target per planned set. `earlier` holds the sets per type of the same exercise higher up in the routine:
 * the history has them all in one row, so the second time starts counting after those.
 */
export function computeTargets(plan: PlanSet[], sessions: Session[], ctx: Ctx, earlier: Partial<Record<SetType, number>> = {}): SetTarget[] {
  const oldestFirst = sortOldestFirst(sessions);

  const totals: Record<SetType, number> = { warmup: 0, normal: 0, failure: 0, dropset: 0 };
  for (const p of plan) totals[p.type] += 1;

  const seen: Record<SetType, number> = { warmup: 0, normal: 0, failure: 0, dropset: 0 };
  const occurrence: number[] = [];
  const labels: string[] = [];
  for (const p of plan) {
    const occ = seen[p.type];
    seen[p.type] += 1;
    occurrence.push(occ);
    if (p.type === "normal") {
      labels.push(`Set ${occ + 1}`);
    } else {
      const name = WARMUP_NAMES[p.type];
      labels.push(totals[p.type] === 1 ? name : `${name} ${occ + 1}`);
    }
  }

  const computeOne = (i: number, prev: SetTarget | undefined, firstWork: Target | null): SetTarget => {
    const p = plan[i];
    const head = { type: p.type, label: labels[i] };
    if (ctx.kind === "skip") {
      return { ...head, basis: null, target: null, reason: "skipped_kind" };
    }
    const hits = hitsFor(oldestFirst, p.type, occurrence[i] + (earlier[p.type] ?? 0));

    if (p.type === "warmup") {
      const last = hits[hits.length - 1];
      const basis: Basis | null = last ? { weightKg: last.weightKg, reps: last.reps } : null;
      const idx = occurrence[i];
      if (ctx.kind === "reps") return { ...head, basis, target: null, reason: "skipped_kind" };
      if (totals.warmup >= 4 && idx >= 3) return { ...head, basis, target: null, reason: "extra_warmup" };
      // No weight, or 0 kg on a bodyweight exercise: nothing to take a percentage of.
      if (!firstWork || !firstWork.weightKg) {
        return { ...head, basis, target: null, reason: "no_history" };
      }
      const spec = warmupSpec(totals.warmup, idx);
      return {
        ...head,
        basis,
        target: { weightKg: roundToStep((firstWork.weightKg * spec.pct) / 100, ctx.stepKg), reps: spec.reps },
        reason: "warmup",
      };
    }

    const info = basisOf(hits);
    if (!info) return { ...head, basis: null, target: null, reason: "no_history" };
    const withDetail = info.detail ? { detail: info.detail } : {};

    if (p.type === "normal" || p.type === "failure") {
      const range = rangeOf(p, ctx);
      const d = workDecision(p.type, info, hits, range, ctx);
      return { ...head, basis: info.basis, target: d.target, reason: d.reason, detail: { ...info.detail, range } };
    }

    // Drop set
    const b = info.basis;
    if (ctx.choice === "match") {
      return { ...head, basis: b, target: { weightKg: b.weightKg, reps: b.reps }, reason: "match_choice", ...withDetail };
    }
    if (ctx.choice !== "train" && ctx.badNightsInARow >= 2) {
      return { ...head, basis: b, target: { weightKg: b.weightKg, reps: b.reps }, reason: "two_bad_nights", ...withDetail };
    }
    const before = prev?.target;
    const weightKg =
      before && before.weightKg !== null
        ? roundToStep(before.weightKg * 0.75, ctx.stepKg)
        : b.weightKg;
    const more = ctx.choice === "ease" ? 0 : 1;
    return { ...head, basis: b, target: { weightKg, reps: b.reps + more }, reason: more === 0 ? "ease" : "drop", ...withDetail };
  };

  const firstNormal = plan.findIndex((p) => p.type === "normal");
  const firstWork = firstNormal >= 0 ? computeOne(firstNormal, undefined, null).target : null;

  const out: SetTarget[] = [];
  for (let i = 0; i < plan.length; i++) {
    const prev = i > 0 ? out[i - 1] : undefined;
    out.push(computeOne(i, prev, firstWork));
  }
  return out;
}

const WARMUP_PERCENT_BY_REPS: Record<number, number> = { 5: 50, 3: 70, 6: 40, 4: 60, 2: 80 };

/** One short plain English sentence explaining a target. */
export function explain(t: SetTarget, ctx: Ctx): string {
  const unit = ctx.unit ?? "kg";
  const basisText = (b: Basis): string =>
    !b.weightKg ? `${b.reps} reps` : `${formatWeight(b.weightKg, unit)} × ${b.reps}`;
  const stepText = `${formatWeight(ctx.stepKg, unit)} ${unit}`;

  switch (t.reason) {
    case "match_choice":
      return "You chose to match last time.";
    case "two_bad_nights":
      return "Two poor nights in a row, so match last time.";
    case "bad_night_failure":
      return "After a poor night, match last time on sets to failure.";
    case "top_of_range":
    {
      const range = t.detail?.range ?? ctx.defaultRepRange;
      return `You reached the top of your ${range.min}-${range.max} range, so add ${stepText} and start again at ${t.target?.reps ?? range.min} reps.`;
    }
    case "one_off":
      return t.basis && t.target
        ? `Last time (${basisText(t.basis)}) was lighter than usual. One session doesn't change your level, so go back to ${basisText(t.target)}.`
        : "Last time was lighter than usual, so go back to your usual weight.";
    case "ease": {
      const days = ctx.layoffDays ?? BREAK_DAYS;
      return days >= LONG_BREAK_DAYS
        ? `You are back after a long break, so this is about ${easePercent(days)}% easier. You build up again from here.`
        : `You are back after a break, so this is about ${easePercent(days)}% easier. Next time you go back to your old level.`;
    }
    case "after_break":
      return t.target ? `You took it easier after your break, so go back to ${basisText(t.target)}.` : "Go back to your level from before the break.";
    case "plus_one": {
      if (t.basis && t.target && t.detail?.average !== undefined && t.detail.lastReps !== undefined) {
        return `Your last session (${t.detail.lastReps}) was well below your recent average (${t.detail.average.toFixed(1)}), so the base is ${t.basis.reps}, and you try ${t.target.reps}.`;
      }
      return t.basis ? `You did ${basisText(t.basis)} last time, so try one more rep.` : "Try one more rep than last time.";
    }
    case "warmup": {
      const pct = t.target ? WARMUP_PERCENT_BY_REPS[t.target.reps] : undefined;
      return pct !== undefined
        ? `Warm-up at ${pct}% of your first work set.`
        : "Warm-up at a percentage of your first work set.";
    }
    case "drop":
      return "25% lighter than the set before, one more rep.";
    case "no_history":
      return "No history for this set yet.";
    case "skipped_kind":
      return ctx.kind === "reps"
        ? "Bodyweight exercises get no warm-up targets."
        : "Timed, distance and assisted exercises don't get targets.";
    case "extra_warmup":
      return "Only three warm-up sets get a target.";
  }
  return "";
}
