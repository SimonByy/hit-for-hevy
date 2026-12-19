/** Round axis steps (1, 2, 2.5 or 5 times a power of ten) that cover min to max in about `count` steps. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw - 1e-12) ?? 10) * power;
  const first = Math.floor(min / step + 1e-9);
  const last = Math.max(first + 1, Math.ceil(max / step - 1e-9));
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

/** At most `count` evenly spread positions from 0 to length - 1, always with the first and the last. */
export function spread(length: number, count: number): number[] {
  if (length <= count) return Array.from({ length }, (_, i) => i);
  return [...new Set(Array.from({ length: count }, (_, i) => Math.round((i * (length - 1)) / (count - 1))))];
}

/** Positions of the dates closest to `count` evenly spread moments, so labels on a time axis don't crowd. */
export function spreadDates(dates: readonly string[], count: number): number[] {
  if (dates.length <= 2) return dates.map((_, i) => i);
  const days = dates.map(dayNumber);
  const first = days[0] as number;
  const last = days[days.length - 1] as number;
  const nearest = (moment: number) => days.reduce((best, day, i) => (Math.abs(day - moment) < Math.abs((days[best] as number) - moment) ? i : best), 0);
  const gap = (last - first) / (count - 1);
  return [...new Set(Array.from({ length: count }, (_, i) => nearest(first + i * gap)))].filter(
    (i, n, all) => n === 0 || n === all.length - 1 || ((days[i] as number) - (days[all[n - 1] as number] as number) > gap * 0.6 && last - (days[i] as number) > gap * 0.6),
  );
}

export function dayNumber(date: string): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000;
}

/** Above this many points, curves turn a busy line into waves. Then the line is straight from point to point. */
const MAX_CURVED = 20;

/** A line through every point, flowing when there are few. It never goes higher or lower than the points themselves. */
export function curve(points: readonly (readonly [number, number])[]): string {
  return points
    .map(([x, y], i) => {
      const before = points[i - 1];
      if (!before) return `M${x.toFixed(1)},${y.toFixed(1)}`;
      if (points.length > MAX_CURVED) return `L${x.toFixed(1)},${y.toFixed(1)}`;
      const middle = ((before[0] + x) / 2).toFixed(1);
      return `C${middle},${before[1].toFixed(1)} ${middle},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join("");
}
