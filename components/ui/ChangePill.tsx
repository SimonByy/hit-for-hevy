/** A change as a small label: green when it went up, quiet when it did not. The sign says it without color too. */
export function ChangePill({ text, up }: { text: string; up: boolean }) {
  return (
    <span
      className={`tnum shrink-0 rounded-[8px] px-2 py-1 text-[13px] leading-[17px] font-semibold whitespace-nowrap ${up ? "bg-positive-fill text-positive" : "bg-fill text-secondary"}`}
    >
      {text}
    </span>
  );
}
