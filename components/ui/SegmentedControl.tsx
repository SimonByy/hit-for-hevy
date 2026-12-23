"use client";

import { useRef, type KeyboardEvent } from "react";

export type SegmentOption<T extends string> = { value: T; label: string };

type SegmentedControlProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  /** null = nothing selected: no thumb, no checked segment. */
  value: T | null;
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
};

/** iOS segmented control with a sliding thumb. Arrow keys move the selection. */
export function SegmentedControl<T extends string>({ options, value, onChange, label, disabled = false }: SegmentedControlProps<T>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const count = options.length;
  const found = options.findIndex((option) => option.value === value);
  const index = Math.max(0, found);

  function select(next: number) {
    const option = options[next];
    if (!option) {
      return;
    }
    onChange(option.value);
    buttons.current[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, at: number) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      select((at + 1) % count);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      select((at - 1 + count) % count);
    }
  }

  return (
    <div role="radiogroup" aria-label={label} className="relative flex h-8 rounded-[9px] bg-fill p-0.5 glass:rounded-full">
      <span
        aria-hidden="true"
        className="segment-thumb pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-[7px] glass:rounded-full bg-thumb shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]"
        style={{
          width: `calc((100% - 4px) / ${count})`,
          transform: `translateX(${index * 100}%)`,
          opacity: found < 0 ? 0 : 1,
        }}
      />
      {options.map((option, at) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(element) => {
              buttons.current[at] = element;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (found < 0 && at === 0) ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, at)}
            className={`relative z-10 min-w-0 flex-1 rounded-[7px] font-semibold ${count > 4 ? "text-[12px] tracking-[-0.2px]" : "text-[13px]"} text-label before:absolute before:-inset-x-0 before:-inset-y-1.5 before:content-['']`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
