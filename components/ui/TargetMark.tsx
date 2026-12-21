/** The bullseye of the logo: this target was hit. Pops in, one after the other by `order`. */
export function TargetMark({ size, order, label }: { size: number; order: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="target-pop shrink-0"
      style={{ animationDelay: `${Math.min(order, 20) * 60}ms` }}
    >
      <circle cx="12" cy="12" r="11" fill="var(--accent)" />
      <circle cx="12" cy="12" r="7" fill="#FFFFFF" />
      <circle cx="12" cy="12" r="3.2" fill="var(--accent)" />
    </svg>
  );
}

/** As good as last time: the target was one step further, and nothing was lost. */
export function TargetHeld() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" role="img" aria-label="Same as last time" className="shrink-0">
      <circle cx="12" cy="12" r="11" fill="var(--fill)" />
      <path d="M8 10h8M8 14h8" stroke="var(--secondary)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** An empty ring in the same place: there was a target, but this set didn't reach it. */
export function TargetMissed() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" role="img" aria-label="Target missed" className="shrink-0">
      <circle cx="12" cy="12" r="10" fill="none" stroke="var(--secondary)" strokeOpacity={0.6} strokeWidth="2" />
    </svg>
  );
}
