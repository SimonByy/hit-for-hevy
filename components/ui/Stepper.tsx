"use client";

import { useRef, useState } from "react";
import { parseStepperInput } from "@/lib/stepper";

type StepperProps = {
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Decimals accepted when typing a value. 0 for whole numbers. */
  decimals?: number;
  /** Unit shown after the value. Not editable. */
  suffix?: string;
  onChange: (value: number) => void;
  /** Used for the button labels, for example "rep range from". */
  label: string;
  /** Accessible name of the value field, for example "Rep range from". Defaults to label. */
  inputLabel?: string;
};

const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * Minus, value, plus. Buttons are 44 points. The value can also be typed in.
 * Typed text is committed on blur or Enter; Escape cancels.
 */
export function Stepper({
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  suffix,
  onChange,
  label,
  inputLabel,
}: StepperProps) {
  const canDecrease = value > min;
  const canIncrease = value < max;
  /** Text being typed. Null when the field is not being edited. */
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);

  function onBlur(text: string) {
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(null);
      return;
    }
    if (draft === null) {
      return;
    }
    setDraft(null);
    const parsed = parseStepperInput(text, { min, max, decimals });
    if (parsed !== null && parsed !== value) {
      onChange(parsed);
    }
  }

  return (
    <div className="flex items-center">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={!canDecrease}
        onClick={() => onChange(Math.max(min, round(value - step)))}
        className="flex h-[44px] w-[44px] items-center justify-center text-[28px] leading-none text-accent disabled:opacity-40"
      >
        <span aria-hidden="true">−</span>
      </button>
      <span className="flex min-w-[3.5ch] items-center justify-center text-[17px] text-label">
        <input
          type="text"
          inputMode={decimals > 0 ? "decimal" : "numeric"}
          enterKeyHint="done"
          autoComplete="off"
          spellCheck={false}
          aria-label={inputLabel ?? label}
          value={draft ?? String(value)}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={(event) => onBlur(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
            } else if (event.key === "Escape") {
              cancelled.current = true;
              event.currentTarget.blur();
            }
          }}
          className="tnum w-[5ch] rounded-[8px] bg-transparent px-1 py-0.5 text-center text-[17px] text-label outline-none focus:bg-fill"
        />
        {suffix ? <span className="ml-1 text-[17px] text-label">{suffix}</span> : null}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={!canIncrease}
        onClick={() => onChange(Math.min(max, round(value + step)))}
        className="flex h-[44px] w-[44px] items-center justify-center text-[28px] leading-none text-accent disabled:opacity-40"
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
