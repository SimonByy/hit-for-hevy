import { addDays } from "@/lib/schedule";
import { bestSet, isRecord, metricValue, type ExerciseInfos, type LoggedSet, type LoggedWorkout } from "@/lib/stats";

export type WeekRecap = {
  start: string;
  end: string;
  workouts: number;
  /** Monday to Sunday: trained or not. */
  trained: boolean[];
  sets: number;
  volumeKg: number;
  /** Exercises with a new best, each once, with the best set of the week. */
  prs: { id: string; title: string; set: LoggedSet }[];
  /** The exercise that grew most against its best of the four weeks before, in %. */
  best: { title: string; percent: number } | null;
};

const COMPARE_DAYS = 28;

/** One week (Monday `start` to Sunday) from everything that was logged. */
export function weekRecap(workouts: readonly LoggedWorkout[], infos: ExerciseInfos, start: string): WeekRecap {
  const end = addDays(start, 6);
  const inWeek = workouts.filter(({ date }) => date >= start && date <= end);
  const setsOf = (id: string, from: string | null, before: string) =>
    workouts
      .filter(({ date }) => (from === null || date >= from) && date < before)
      .flatMap((workout) => workout.exercises.filter((exercise) => exercise.id === id).flatMap((exercise) => exercise.sets));

  const names = new Map(inWeek.flatMap((workout) => workout.exercises.map(({ id, title }) => [id, infos[id]?.title ?? title] as const)));
  const prs: WeekRecap["prs"] = [];
  let best: WeekRecap["best"] = null;
  let sets = 0;
  let volumeKg = 0;
  for (const [id, title] of names) {
    const type = infos[id]?.type ?? "weight_reps";
    const now = setsOf(id, start, addDays(end, 1));
    sets += now.filter(([kind, , reps]) => kind !== "w" && (reps ?? 0) > 0).length;
    volumeKg += metricValue("volume", type, now) ?? 0;
    const top = bestSet(now);
    if (top !== null && isRecord(type, now, setsOf(id, null, start))) prs.push({ id, title, set: top });
    const e1rm = metricValue("e1rm", type, now);
    const earlier = metricValue("e1rm", type, setsOf(id, addDays(start, -COMPARE_DAYS), start));
    if (e1rm !== null && earlier !== null) {
      const percent = (e1rm / earlier - 1) * 100;
      if (percent >= 0.1 && (best === null || percent > best.percent)) best = { title, percent };
    }
  }
  return {
    start,
    end,
    workouts: inWeek.length,
    trained: Array.from({ length: 7 }, (_, i) => inWeek.some(({ date }) => date === addDays(start, i))),
    sets,
    volumeKg,
    prs,
    best,
  };
}
