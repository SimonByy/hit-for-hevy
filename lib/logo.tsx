const BLUE = "#3B9DFF";
const WHITE = "#FFFFFF";
export const LOGO_BACKGROUND = "#12161F";

/**
 * The logo: a barbell with a bullseye in the middle, in a 100 x 100 box. One drawing for the app icon and the pages.
 * Flat, no gradient, no Hevy marks. Everything stays within the circle Android may cut the icon to.
 */
export function LogoShapes() {
  return (
    <>
      <rect x="10" y="46" width="80" height="8" rx="4" fill={WHITE} />
      <rect x="16" y="31" width="9" height="38" rx="3" fill={WHITE} />
      <rect x="75" y="31" width="9" height="38" rx="3" fill={WHITE} />
      <circle cx="50" cy="50" r="23" fill={LOGO_BACKGROUND} />
      <circle cx="50" cy="50" r="19" fill={BLUE} />
      <circle cx="50" cy="50" r="12" fill={WHITE} />
      <circle cx="50" cy="50" r="5.5" fill={BLUE} />
    </>
  );
}

/** The logo in one color, for the Android badge. The gaps between the rings are real openings. */
export function BadgeShapes() {
  return (
    <>
      <rect x="10" y="46" width="17" height="8" rx="4" fill={WHITE} />
      <rect x="73" y="46" width="17" height="8" rx="4" fill={WHITE} />
      <rect x="16" y="31" width="9" height="38" rx="3" fill={WHITE} />
      <rect x="75" y="31" width="9" height="38" rx="3" fill={WHITE} />
      <circle cx="50" cy="50" r="15.5" fill="none" stroke={WHITE} strokeWidth="7" />
      <circle cx="50" cy="50" r="5.5" fill={WHITE} />
    </>
  );
}
