/** Appearance preference. "system" follows the device (prefers-color-scheme). */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Style preference, next to light or dark. "glass" is the Soft glass look, the default. */
export const LOOKS = ["classic", "glass"] as const;
export type Look = (typeof LOOKS)[number];

/** Cookie names. Per device, not stored on the server. */
export const LOOK_COOKIE = "hit_look";
export const THEME_COOKIE = "hit_theme";
export const THEME_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** The color above the page, per look: --bg and --wall-top in globals.css. iOS paints the status bar with it. */
export const THEME_COLORS = {
  classic: { light: "#F2F2F7", dark: "#14161B" },
  glass: { light: "#D3E7FB", dark: "#11253C" },
} as const;

/** Anything that is not "light" or "dark" means "system". */
export function parseTheme(value: unknown): Theme {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

/** Anything that is not "classic" means Soft glass. */
export function parseLook(value: unknown): Look {
  return value === "classic" ? "classic" : "glass";
}

/**
 * Inline script for <head>, so the theme is set before first paint. It reads the cookies, sets data-theme and
 * data-look on <html>, and adds the theme-color tags. They are not in the viewport of app/layout.tsx: Next.js would
 * put those back after ours, with the colors of another look.
 */
export const THEME_INIT_SCRIPT = [
  "(function(){try{",
  `var m=document.cookie.match(/(?:^|;\\s*)${THEME_COOKIE}=([^;]*)/);`,
  'var t=m?m[1]:"system";',
  'if(t!=="light"&&t!=="dark"){t="system"}',
  `var g=!/(?:^|;\\s*)${LOOK_COOKIE}=classic(?:;|$)/.test(document.cookie);`,
  'var d=document.documentElement.dataset;d.theme=t;d.look=g?"glass":"classic";',
  `var c=g?${JSON.stringify(THEME_COLORS.glass)}:${JSON.stringify(THEME_COLORS.classic)};`,
  '["light","dark"].forEach(function(s){var e=document.createElement("meta");e.name="theme-color";',
  'e.media="(prefers-color-scheme: "+s+")";e.content=c[t==="system"?s:t];document.head.appendChild(e)})',
  "}catch(e){}})();",
].join("");
