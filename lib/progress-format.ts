import type { BodyweightPoint, ExercisePoint, LoggedSet, Metric, Period, StrengthPoint, WeekPoint } from "@/lib/stats";
import { compareWeeks } from "@/lib/stats";
import { LB_IN_KG, type WeightUnit } from "@/lib/units";

export const METRIC_LABEL: Record<Metric, string> = {
  strength: "Strength",
  e1rm: "Est. 1RM",
  heaviest: "Heaviest set",
  volume: "Volume",
  reps: "Reps",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "3 Nov", or "3 Nov 2025" with the year. */
export function formatDay(date: string, year = false): string {
  const label = `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
  return year ? `${label} ${date.slice(0, 4)}` : label;
}

/** "Nov 2025", for axes longer than a year. */
export function formatMonth(date: string): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
}

function grouped(value: number, decimals: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals }).format(value);
}

export const toUnit = (kg: number, unit: WeightUnit) => (unit === "kg" ? kg : kg / LB_IN_KG);

/** A weight without its unit: whole numbers from 1,000 on, one decimal below. */
export function formatKg(kg: number, unit: WeightUnit): string {
  const value = toUnit(kg, unit);
  return grouped(value, Math.abs(value) >= 1000 ? 0 : 1);
}

/** Short enough for a tile: "850", "7.9k", "31k". */
export function compact(value: number): string {
  if (value < 1000) return String(Math.round(value));
  return `${grouped(value / 1000, value < 10_000 ? 1 : 0)}k`;
}

/** A metric value with its unit: "80 kg", "240 reps". */
export function formatMetric(metric: Metric, value: number, unit: WeightUnit): string {
  return metric === "reps" ? `${grouped(value, 0)} reps` : `${formatKg(value, unit)} ${unit}`;
}

export function formatPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const shown = Math.abs(rounded) >= 10 ? Math.round(rounded) : rounded;
  return `${shown > 0 ? "+" : shown < 0 ? "−" : ""}${Math.abs(shown)}%`;
}

const change = (from: number, to: number) => (from === 0 ? "" : ` (${formatPercent(((to - from) / from) * 100)})`);

/** A work set as logged: "80 × 8", or "12 reps" without weight. */
export function formatSet([kind, kg, reps]: LoggedSet, unit: WeightUnit): string {
  const text = kg !== null && kg > 0 ? `${formatWeightExact(kg, unit)} × ${reps ?? 0}` : `${reps ?? 0} reps`;
  return kind === "d" ? `${text} drop` : kind === "f" ? `${text} to failure` : text;
}

/** Two decimals, because logged weights like 14.75 must read as they were entered. */
function formatWeightExact(kg: number, unit: WeightUnit): string {
  return grouped(toUnit(kg, unit), unit === "kg" ? 2 : 1);
}

const PERIOD_TEXT: Record<Exclude<Period, "All">, string> = {
  "1W": "in 1 week",
  "4W": "in 4 weeks",
  "3M": "in 3 months",
  "6M": "in 6 months",
  "1Y": "in 1 year",
};

const PERIOD_TITLE: Record<Period, string> = {
  "1W": "Last week",
  "4W": "Last 4 weeks",
  "3M": "Last 3 months",
  "6M": "Last 6 months",
  "1Y": "Last year",
  All: "All time",
};
export const periodTitle = (period: Period) => PERIOD_TITLE[period];

/** "in 3 months", or "since Apr 2025" for everything. */
export const periodText = (period: Period, first: string) => (period === "All" ? `since ${formatMonth(first)}` : PERIOD_TEXT[period]);

/** "Bench Press est. 1RM: 70 → 80 kg (+14%) in 3 months" */
export function exerciseSummary(title: string, metric: Metric, points: readonly ExercisePoint[], period: Period, unit: WeightUnit): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return "";
  const name = `${title} ${metric === "e1rm" ? "est. 1RM" : METRIC_LABEL[metric].toLowerCase()}`;
  if (points.length === 1) return `${name}: ${formatMetric(metric, last.value, unit)}, one workout so far`;
  const from = formatMetric(metric, first.value, unit).split(" ")[0];
  return `${name}: ${from} → ${formatMetric(metric, last.value, unit)}${change(first.value, last.value)} ${periodText(period, first.date)}`;
}

/** "Chest volume: 5,200 → 6,100 kg a week (+17%) in 3 months" */
export function weeklySummary(name: string, metric: "volume" | "reps", points: readonly WeekPoint[], period: Period, unit: WeightUnit): string {
  const first = points[0];
  if (!first) return "";
  const compared = compareWeeks(points);
  const label = `${name} ${metric}`;
  if (compared === null) return `${label}: ${formatMetric(metric, points[points.length - 1]?.value ?? 0, unit)} this week`;
  const from = formatMetric(metric, compared.from, unit).split(" ")[0];
  return `${label}: ${from} → ${formatMetric(metric, compared.to, unit)} a week${change(compared.from, compared.to)} ${periodText(period, first.date)}`;
}

/** "Overall strength: +8% in 3 months" */
export function strengthSummary(points: readonly StrengthPoint[], period: Period, name = "Overall"): string {
  const first = points[0];
  const last = points[points.length - 1];
  return first && last ? `${name} strength: ${formatPercent(last.value)} ${periodText(period, first.date)}` : "";
}

/** "Bodyweight: 82 → 80.5 kg (−1.8%) in 3 months", from the 7-day averages. */
export function bodyweightSummary(points: readonly BodyweightPoint[], period: Period, unit: WeightUnit): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return "";
  if (points.length === 1) return `Bodyweight: ${formatKg(last.value, unit)} ${unit}, logged once so far`;
  return `Bodyweight: ${formatKg(first.average, unit)} → ${formatKg(last.average, unit)} ${unit}${change(first.average, last.average)} ${periodText(period, first.date)}`;
}

/** Reads a weight the user typed ("82,5" or "82.5") in their unit. Null when it is not a number. */
export function parseWeight(text: string, unit: WeightUnit): number | null {
  const clean = text.trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(clean)) return null;
  return unit === "kg" ? Number(clean) : Number(clean) * LB_IN_KG;
}
