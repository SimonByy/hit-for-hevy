"use client";

import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { dayNumber, niceTicks, spread } from "@/lib/chart-scale";
import { formatDay, formatMonth } from "@/lib/progress-format";

export type ChartPoint = {
  date: string;
  value: number;
  /** Second, smoothed line: trend or 7-day average. */
  line?: number | null;
  /** A PR: larger, ringed dot. */
  marked?: boolean;
  /** Bars only: the running week, drawn lighter. */
  faded?: boolean;
};

const W = 358;
const H = 216;
const TOP = 12;
const BOTTOM = 24;
const RIGHT = 44;
const LEFT = 4;
/** Above this many points, dots would touch; the line and the PR marks stay. */
const MAX_DOTS = 45;

/**
 * One series over time, as a line or as bars. Touch or drag to pick a point; `detail` says what it was.
 * With `smooth`, the points are faint and their smoothed line is the main one.
 */
export function Chart({
  kind,
  points,
  label,
  tick,
  detail,
  hint,
  picked: pickedOutside,
  onPick,
  smooth = false,
}: {
  kind: "line" | "bar";
  points: readonly ChartPoint[];
  /** The summary in words, for screen readers. */
  label: string;
  tick: (value: number) => string;
  /** What to say below the chart about a picked point. Without it, the screen shows the pick itself. */
  detail?: (index: number) => ReactNode;
  hint?: string;
  /** With onPick the screen keeps the choice: a tap picks a point, the same one again lets it go. */
  picked?: number | null;
  onPick?: (index: number | null) => void;
  smooth?: boolean;
}) {
  const [pickedHere, setPickedHere] = useState<number | null>(null);
  const picked = onPick ? (pickedOutside ?? null) : pickedHere;
  const setPicked = onPick ?? setPickedHere;
  const touch = useRef<{ x: number; y: number } | null>(null);
  const selected = picked !== null && picked < points.length ? picked : null;

  const values = points.flatMap((point) => [point.value, ...(typeof point.line === "number" ? [point.line] : [])]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const ticks = niceTicks(kind === "bar" ? 0 : low, high);
  const yMin = ticks[0] as number;
  const yMax = ticks[ticks.length - 1] as number;
  const y = (value: number) => TOP + (1 - (value - yMin) / (yMax - yMin)) * (H - TOP - BOTTOM);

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

  const path = (pick: (point: ChartPoint) => number | null | undefined) => {
    let open = false;
    return points
      .map((point, i) => {
        const value = pick(point);
        if (typeof value !== "number") {
          open = false;
          return "";
        }
        const command = `${open ? "L" : "M"}${x(i).toFixed(1)},${y(value).toFixed(1)}`;
        open = true;
        return command;
      })
      .join("");
  };

  function pickAt(event: MouseEvent<SVGSVGElement>, tap = false) {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    let nearest = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - at) < Math.abs(x(nearest) - at)) nearest = i;
    });
    setPicked(tap && onPick && nearest === selected ? null : nearest);
  }

  /** A tap or a sideways drag picks a point; scrolling the page over the chart does not. */
  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (onPick) return;
    if (event.pointerType === "mouse") return pickAt(event);
    const from = touch.current;
    if (from === null) return;
    const across = Math.abs(event.clientX - from.x);
    if (across > 6 && across > Math.abs(event.clientY - from.y)) pickAt(event);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") return setPicked(null);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setPicked(Math.min(points.length - 1, Math.max(0, (selected ?? (step > 0 ? -1 : points.length)) + step)));
  }

  const long = days > 400;
  const dots = kind === "line" && points.length <= MAX_DOTS;
  const barWidth = Math.min(28, Math.max(2, slot - 2));

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label}. Use the left and right arrow keys to read each point.`}
        tabIndex={0}
        data-no-swipe
        onClick={(event) => pickAt(event, true)}
        onPointerDown={(event) => {
          touch.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={onPointerMove}
        onKeyDown={onKeyDown}
        className="block w-full touch-pan-y rounded-[6px] outline-none select-none focus-visible:outline-2 focus-visible:outline-accent"
      >
        {ticks.map((value) => (
          <g key={value}>
            <line x1={LEFT} x2={W - RIGHT} y1={y(value)} y2={y(value)} stroke="var(--separator)" strokeWidth={0.5} />
            <text x={W - RIGHT + 6} y={y(value) + 4} fontSize={11} fill="var(--secondary)" className="tnum">
              {tick(value)}
            </text>
          </g>
        ))}
        {spread(points.length, long ? 3 : 4).map((i, n, all) => (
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

        {selected !== null ? (
          <line x1={x(selected)} x2={x(selected)} y1={TOP} y2={H - BOTTOM} stroke="var(--secondary)" strokeWidth={1} />
        ) : null}

        {kind === "bar"
          ? points.map((point, i) => {
              const height = y(yMin) - y(point.value);
              if (height <= 0) return null;
              const r = Math.min(4, barWidth / 2, height);
              const left = x(i) - barWidth / 2;
              const right = left + barWidth;
              const top = y(point.value);
              return (
                <path
                  key={point.date}
                  d={`M${left},${y(yMin)}V${top + r}Q${left},${top} ${left + r},${top}H${right - r}Q${right},${top} ${right},${top + r}V${y(yMin)}Z`}
                  fill="var(--accent)"
                  fillOpacity={selected === i ? 1 : selected !== null ? 0.3 : point.faded ? 0.3 : 0.6}
                />
              );
            })
          : null}

        {smooth ? null : kind === "line" ? (
          <path
            d={path((point) => point.value)}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
        {smooth || kind === "bar" ? (
          <path
            d={path((point) => point.line)}
            fill="none"
            stroke={kind === "bar" ? "var(--label)" : "var(--accent)"}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}

        {kind === "line"
          ? points.map((point, i) =>
              point.marked ? (
                <circle
                  key={point.date}
                  cx={x(i)}
                  cy={y(point.value)}
                  r={5}
                  fill="var(--group)"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                />
              ) : dots || smooth ? (
                <circle
                  key={point.date}
                  cx={x(i)}
                  cy={y(point.value)}
                  r={3}
                  fill="var(--accent)"
                  fillOpacity={smooth ? 0.5 : 1}
                />
              ) : null,
            )
          : null}
        {kind === "line" && selected !== null ? (
          <circle
            cx={x(selected)}
            cy={y((points[selected] as ChartPoint).value)}
            r={6}
            fill="var(--accent)"
            stroke="var(--group)"
            strokeWidth={2}
          />
        ) : null}
      </svg>
      {detail ? (
        <div aria-live="polite" className="min-h-[62px] pt-2 text-[15px] leading-[20px] text-secondary">
          {selected === null ? hint : detail(selected)}
        </div>
      ) : null}
    </div>
  );
}
