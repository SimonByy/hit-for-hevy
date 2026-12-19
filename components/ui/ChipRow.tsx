"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A row of filter chips that scrolls sideways, edge to edge. The first chosen chip is kept in view. */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const shown = useRef<Element | null>(null);

  useEffect(() => {
    const box = row.current;
    const chip = box?.querySelector('[aria-pressed="true"]') ?? null;
    // Only when the choice changed, so it never works against the user's own scrolling.
    if (box === null || chip === null || chip === shown.current) return;
    shown.current = chip;
    const inside = box.getBoundingClientRect();
    const at = chip.getBoundingClientRect();
    if (at.left < inside.left + 16) box.scrollLeft -= inside.left + 16 - at.left;
    else if (at.right > inside.right - 16) box.scrollLeft += at.right - inside.right + 16;
  });

  return (
    <div ref={row} role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {children}
    </div>
  );
}

/** One filter. The pill is 32px high; the touch area around it is 44px. */
export function Chip({
  selected,
  onClick,
  color,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  /** A colored dot before the name. */
  color?: string;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="flex h-11 shrink-0 items-center active:opacity-60">
      <span
        className={`flex h-8 items-center rounded-full px-3.5 text-[15px] whitespace-nowrap ${selected ? "bg-accent font-semibold text-on-accent" : "bg-group text-label"}`}
      >
        {color ? (
          <span aria-hidden="true" className="mr-2 h-2.5 w-2.5 rounded-full" style={{ background: selected ? "currentColor" : color }} />
        ) : null}
        {children}
      </span>
    </button>
  );
}
