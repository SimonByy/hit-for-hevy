"use client";

import { useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { curve, dayNumber, niceTicks, spread, spreadDates } from "@/lib/chart-scale";
import { formatDay, formatMonth } from "@/lib/progress-format";

export type ChartPoint = {
  date: string;
  value: number;
  /** Second, smoothed line: trend or 7-day average. */
  line?: number | null;
  /** A PR: an open dot. */
  marked?: boolean;
  /** Bars only: the running week, drawn lighter. */
  faded?: boolean;
};

const W = 358;
const H = 196;
const TOP = 10;
const BOTTOM = 24;
const RIGHT = 40;
const LEFT = 2;

/**
 * One series over time, as a filled line or as bars. A tap picks a point, the same one again lets it go; with
 * `scrub` a sideways drag works too. The screen says what was picked. With `smooth`, the points are faint and
 * their smoothed line is the main one.
 */
export function Chart({
  kind,
  points,
  label,
  tick,
  picked,
  onPick,
  color = "var(--accent)",
  smooth = false,
  scrub = false,
}: {
  kind: "line" | "bar";
  points: readonly ChartPoint[];
  /** The summary in words, for screen readers. */
  label: string;
  tick: (value: number) => string;
  picked: number | null;
  onPick: (index: number | null) => void;
  color?: string;
  smooth?: boolean;
  scrub?: boolean;
}) {
  const touch = useRef<{ x: number; y: number; dragged: boolean } | null>(null);
  const selected = picked !== null && picked < points.length ? picked : null;

  const values = points.flatMap((point) => [point.value, ...(typeof point.line === "number" ? [point.line] : [])]);
  const ticks = niceTicks(kind === "bar" ? 0 : Math.min(...values), Math.max(...values), 3);
  const yMin = ticks[0] as number;
  const yMax = ticks[ticks.length - 1] as number;
  const y = (value: number) => TOP + (1 - (value - yMin) / (yMax - yMin)) * (H - TOP - BOTTOM);
  const floor = H - BOTTOM;

  const plot = W - LEFT - RIGHT;
  const slot = plot / points.length;
  const first = dayNumber(points[0]?.date ?? "2026-01-01");
  const days = dayNumber(points[points.length - 1]?.date ?? "2026-01-01") - first;
  const pad = 8;
  const x = (index: number) => {
    if (kind === "bar") return LEFT + slot * (index + 0.5);
    if (days === 0) return LEFT + plot / 2;
    return LEFT + pad + ((dayNumber((points[index] as ChartPoint).date) - first) / days) * (plot - 2 * pad);
  };
  const positions = (pick: (point: ChartPoint) => number | null | undefined) =>
    points.flatMap((point, i): [number, number][] => {
      const value = pick(point);
      return typeof value === "number" ? [[x(i), y(value)]] : [];
    });
  const main = positions((point) => (smooth ? point.line : point.value));
  const start = main[0];
  const end = main[main.length - 1];
  const dot = selected !== null ? ([x(selected), y((points[selected] as ChartPoint).value)] as const) : end;

  function pickAt(event: MouseEvent<SVGSVGElement>, tap: boolean) {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    let nearest = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - at) < Math.abs(x(nearest) - at)) nearest = i;
    });
    onPick(tap && nearest === selected ? null : nearest);
  }

  /** Scrolling the page over the chart picks nothing. */
  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const from = touch.current;
    if (!scrub || event.pointerType === "mouse" || from === null) return;
    const across = Math.abs(event.clientX - from.x);
    if (across > 6 && across > Math.abs(event.clientY - from.y)) {
      from.dragged = true;
      pickAt(event, false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") return onPick(null);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    onPick(Math.min(points.length - 1, Math.max(0, (selected ?? (step > 0 ? -1 : points.length)) + step)));
  }

  const long = days > 400;
  const barWidth = Math.min(28, Math.max(2, slot * 0.76));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${label}. Use the left and right arrow keys to read each point.`}
      tabIndex={0}
      data-no-swipe
      onClick={(event) => {
        // The click at the end of a drag must not let go of what was picked.
        if (!touch.current?.dragged) pickAt(event, true);
      }}
      onPointerDown={(event) => {
        touch.current = { x: event.clientX, y: event.clientY, dragged: false };
      }}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      className="block w-full touch-pan-y rounded-[6px] outline-none select-none focus-visible:outline-2 focus-visible:outline-accent"
    >
      {ticks.map((value) => (
        <g key={value}>
          <line x1={LEFT} x2={W - RIGHT} y1={y(value)} y2={y(value)} stroke="var(--separator)" strokeWidth={0.5} />
          <text x={W} y={y(value) + 4} fontSize={11} textAnchor="end" fill="var(--secondary)" className="tnum">
            {tick(value)}
          </text>
        </g>
      ))}
      {(kind === "bar" ? spread(points.length, long ? 3 : 4) : spreadDates(points.map((point) => point.date), long ? 3 : 4)).map((i, n, all) => (
        <text
          key={i}
          x={x(i)}
          y={H - 6}
          fontSize={11}
          fill="var(--secondary)"
          textAnchor={all.length === 1 ? "middle" : n === 0 ? "start" : n === all.length - 1 ? "end" : "middle"}
        >
          {long ? formatMonth((points[i] as ChartPoint).date) : formatDay((points[i] as ChartPoint).date)}
        </text>
      ))}

      {kind === "bar" ? (
        <>
          {points.map((point, i) => {
            const height = floor - y(point.value);
            if (height <= 0) return null;
            const r = Math.min(5, barWidth / 2, height);
            const left = x(i) - barWidth / 2;
            const right = left + barWidth;
            const top = y(point.value);
            return (
              <path
                key={point.date}
                d={`M${left},${floor}V${top + r}Q${left},${top} ${left + r},${top}H${right - r}Q${right},${top} ${right},${top + r}V${floor}Z`}
                fill={color}
                fillOpacity={selected === i ? 1 : selected !== null || point.faded ? 0.3 : 0.75}
              />
            );
          })}
          <path d={curve(positions((point) => point.line))} fill="none" stroke="var(--label)" strokeWidth={2} strokeLinecap="round" />
        </>
      ) : (
        <>
          {main.length > 1 && start && end ? (
            <path d={`${curve(main)}L${end[0]},${floor}L${start[0]},${floor}Z`} fill={color} fillOpacity={0.14} />
          ) : null}
          <path d={curve(main)} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          {points.map((point, i) =>
            smooth ? (
              <circle key={point.date} cx={x(i)} cy={y(point.value)} r={3} fill={color} fillOpacity={0.5} />
            ) : point.marked ? (
              <circle key={point.date} cx={x(i)} cy={y(point.value)} r={4} fill="var(--group)" stroke={color} strokeWidth={2.5} />
            ) : null,
          )}
          {selected !== null ? (
            <line x1={x(selected)} x2={x(selected)} y1={TOP} y2={floor} stroke="var(--secondary)" strokeWidth={1} />
          ) : null}
          {dot ? <circle cx={dot[0]} cy={dot[1]} r={6} fill={color} stroke="var(--group)" strokeWidth={2.5} /> : null}
        </>
      )}
    </svg>
  );
}

/** A small line without axes, for a row in a list. The number next to it says the same in words. */
export function Sparkline({ values, color = "var(--accent)" }: { values: readonly number[]; color?: string }) {
  if (values.length < 2) return <span className="w-[72px] shrink-0" aria-hidden="true" />;
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const points = values.map((value, i): [number, number] => [3 + (i / (values.length - 1)) * 66, 3 + (1 - (value - low) / span) * 24]);
  return (
    <svg viewBox="0 0 72 30" width={72} height={30} aria-hidden="true" className="shrink-0">
      <path d={curve(points)} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
