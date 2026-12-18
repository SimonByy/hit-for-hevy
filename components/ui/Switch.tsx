"use client";

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
};

/** iOS switch, 51 by 31 points. Uses the system green when on. */
export function Switch({ checked, onChange, label, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`switch-track relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full ${checked ? "bg-switch-on" : "bg-switch-off"} disabled:opacity-40`}
    >
      <span
        aria-hidden="true"
        className={`switch-knob absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15),0_1px_1px_rgba(0,0,0,0.16)] ${checked ? "translate-x-[20px]" : "translate-x-0"}`}
      />
    </button>
  );
}
