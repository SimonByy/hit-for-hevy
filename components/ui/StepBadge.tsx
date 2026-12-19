import { Check } from "lucide-react";

/** The number of a setup step, or a check once it is done. */
export function StepBadge({ number, done = false }: { number: number; done?: boolean }) {
  if (done) {
    return (
      <span role="img" aria-label="Done" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-white">
        <Check size={16} strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fill text-[15px] font-semibold text-secondary">
      {number}
    </span>
  );
}
