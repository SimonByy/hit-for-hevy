"use client";

import { useRef, useState } from "react";
import { Row } from "@/components/ui/Row";
import { formatLine, isStyle, MAX_STYLE, STYLE_PRESETS } from "@/lib/notes";
import type { WeightUnit } from "@/lib/units";

const SAMPLES = [
  { type: "warmup", label: "Warm-up", target: { weightKg: 40, reps: 5 } },
  { type: "normal", label: "Set 1", target: { weightKg: 82, reps: 6 } },
  { type: "normal", label: "Set 2", target: { weightKg: 77, reps: 8 } },
] as const;

/** An example line of a style. Pounds get their own round numbers. */
export function sampleLine(style: string, unit: WeightUnit, at: 0 | 1 | 2 = 1): string {
  const { target, ...set } = SAMPLES[at];
  const pounds = [90, 180, 170][at] as number;
  return formatLine({ ...set, target: { ...target, weightKg: unit === "lb" ? pounds / 2.2046226218 : target.weightKg } }, unit, style) ?? "";
}

/** How the targets look in the Hevy notes: one of the presets, or the user's own text. */
export function NoteStyle({
  value,
  unit,
  warmups,
  onChange,
}: {
  value: string;
  unit: WeightUnit;
  /** Warm-ups are written too, so the example shows one. */
  warmups: boolean;
  onChange: (style: string) => void;
}) {
  const isPreset = (style: string) => (STYLE_PRESETS as readonly string[]).includes(style);
  const [writing, setWriting] = useState(!isPreset(value));
  const [text, setText] = useState(isPreset(value) ? "Set {set} goal: {goal}" : value);
  const field = useRef<HTMLInputElement>(null);
  const style = text.trim();
  const usable = isStyle(style);

  function write(next: string) {
    setText(next);
    if (isStyle(next.trim())) onChange(next.trim());
  }

  /** The curly braces are hard to reach on a phone, so a button puts them where the cursor is. */
  function insert(mark: "{set}" | "{goal}") {
    const input = field.current;
    const from = input?.selectionStart ?? text.length;
    const to = input?.selectionEnd ?? text.length;
    write(`${text.slice(0, from)}${mark}${text.slice(to)}`);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(from + mark.length, from + mark.length);
    });
  }

  return (
    <>
      <p className="px-4 pt-3 pb-1 text-[15px] leading-[20px] text-secondary">How your goals look in Hevy</p>
      {STYLE_PRESETS.map((preset) => (
        <Row
          key={preset}
          label={<span className="tnum">{sampleLine(preset, unit)}</span>}
          checked={!writing && value === preset}
          onClick={() => {
            setWriting(false);
            onChange(preset);
          }}
        />
      ))}
      <Row
        label="Your own"
        checked={writing}
        onClick={() => {
          setWriting(true);
          if (usable) onChange(style);
        }}
      />
      {writing ? (
        <div className="flex flex-col gap-3 px-4 py-3">
          <input
            ref={field}
            type="text"
            aria-label="Your own text"
            value={text}
            maxLength={MAX_STYLE}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(event) => write(event.target.value)}
            className="h-11 w-full rounded-[10px] bg-fill px-3 text-[17px] text-label outline-none"
          />
          <div className="flex gap-2">
            {(
              [
                ["{set}", "Add set"],
                ["{goal}", "Add goal"],
              ] as const
            ).map(([mark, label]) => (
              <button
                key={mark}
                type="button"
                disabled={text.includes(mark)}
                onClick={() => insert(mark)}
                className="h-11 flex-1 rounded-[10px] bg-fill text-[15px] font-semibold text-accent active:opacity-60 disabled:opacity-40"
              >
                {label}
              </button>
            ))}
          </div>
          {usable ? (
            <div>
              <p className="text-[13px] leading-[18px] text-secondary">In Hevy</p>
              <p className="tnum text-[17px] leading-[24px] break-words whitespace-pre-line text-label">
                {([0, 1, 2] as const)
                  .filter((at) => at > 0 || warmups)
                  .map((at) => sampleLine(style, unit, at))
                  .join("\n")}
              </p>
            </div>
          ) : (
            <p role="status" className="text-[15px] leading-[20px] text-label">
              {!text.includes("{goal}")
                ? "Add {goal}: that becomes the weight and reps."
                : style === "{goal}"
                  ? "Add a word, a sign or {set} too, so HIT knows its own lines."
                  : "Use {goal} and {set} only once."}
            </p>
          )}
        </div>
      ) : null}
    </>
  );
}
