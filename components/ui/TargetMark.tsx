/**
 * The app icon without its background: an arrow in the bullseye. Pops in, one after the other by `order`.
 * Same drawing as AppMark, with thicker lines because it is shown small.
 */
export function TargetMark({ size, order, label }: { size: number; order: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="10 4 84 84"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="target-pop shrink-0"
      style={{ animationDelay: `${Math.min(order, 20) * 60}ms` }}
    >
      <circle cx="44" cy="56" r="28" fill="none" stroke="var(--accent)" strokeWidth="8" />
      <circle cx="44" cy="56" r="13" fill="none" stroke="var(--accent)" strokeWidth="6.5" />
      <path d="M47 53L79 21M79 21V9M79 21H91M71 29V17M71 29H83" fill="none" stroke="var(--label)" strokeWidth="6" strokeLinecap="round" />
      <path d="M42 58L55 53L47 45Z" fill="var(--label)" />
    </svg>
  );
}

/** An empty ring in the same place: there was a target, but this set didn't reach it. */
export function TargetMissed() {
  return (
    <svg width={24} height={24} viewBox="10 4 84 84" role="img" aria-label="Target missed" className="shrink-0">
      <circle cx="44" cy="56" r="28" fill="none" stroke="var(--secondary)" strokeOpacity={0.6} strokeWidth="6" />
    </svg>
  );
}
