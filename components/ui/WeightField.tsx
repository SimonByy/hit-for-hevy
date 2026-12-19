/** A weight as a form row: name on the left, number and unit on the right. Accepts a comma or a point. */
export function WeightField({
  label,
  value,
  onChange,
  unit,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="flex min-h-[44px] items-center gap-2 px-4 text-[17px] text-label">
      <span className="flex-1">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoFocus={autoFocus}
        autoComplete="off"
        maxLength={7}
        placeholder="0"
        className="tnum h-11 w-24 bg-transparent text-right text-[17px] text-label outline-none placeholder:text-secondary"
      />
      <span className="text-secondary">{unit}</span>
    </label>
  );
}
