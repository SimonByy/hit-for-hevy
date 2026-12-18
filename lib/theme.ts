/** Appearance preference. "system" follows the device (prefers-color-scheme). */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Cookie name. Per device, not stored on the server. */
export const THEME_COOKIE = "hit_theme";
export const THEME_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** Same values as the viewport themeColor in app/layout.tsx. */
export const THEME_COLORS = { light: "#F2F2F7", dark: "#000000" } as const;

/** Anything that is not "light" or "dark" means "system". */
export function parseTheme(value: unknown): Theme {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

/**
 * Inline script for <head>, so the theme is set before first paint.
 * It only reads the cookie and sets data-theme on <html>. A forced theme also
 * updates the theme-color meta tags once the document has loaded.
 */
export const THEME_INIT_SCRIPT = [
  "(function(){try{",
  `var m=document.cookie.match(/(?:^|;\\s*)${THEME_COOKIE}=([^;]*)/);`,
  'var t=m?m[1]:"system";',
  'if(t!=="light"&&t!=="dark"){t="system"}',
  "document.documentElement.dataset.theme=t;",
  'if(t!=="system"){document.addEventListener("DOMContentLoaded",function(){',
  `var c=t==="dark"?"${THEME_COLORS.dark}":"${THEME_COLORS.light}";`,
  'document.querySelectorAll(\'meta[name="theme-color"]\').forEach(function(e){e.setAttribute("content",c)})',
  "})}",
  "}catch(e){}})();",
].join("");
