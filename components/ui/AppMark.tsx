import { LOGO_BACKGROUND, LogoShapes } from "@/lib/logo";

/** The app icon, for use inside pages. */
export function AppMark({ size = 96 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="HIT icon"
      style={{ borderRadius: size * 0.2237, background: LOGO_BACKGROUND }}
    >
      <LogoShapes />
    </svg>
  );
}
