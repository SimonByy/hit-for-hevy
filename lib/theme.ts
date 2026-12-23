/** Appearance preference. "system" follows the device (prefers-color-scheme). */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Style preference, next to light or dark. "glass" is the Soft glass look. */
export const LOOKS = ["classic", "glass"] as const;
export type Look = (typeof LOOKS)[number];

/** Cookie names. Per device, not stored on the server. */
export const LOOK_COOKIE = "hit_look";
export const THEME_COOKIE = "hit_theme";
export const THEME_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** The color around the page, per look. The classic ones are the same as the viewport themeColor in app/layout.tsx. */
export const THEME_COLORS = {
  classic: { light: "#F2F2F7", dark: "#14161B" },
  glass: { light: "#D3E7FB", dark: "#11253C" },
} as const;

/** Anything that is not "light" or "dark" means "system". */
export function parseTheme(value: unknown): Theme {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

/** Anything that is not "glass" means the classic look. */
export function parseLook(value: unknown): Look {
  return value === "glass" ? "glass" : "classic";
}

/**
 * Inline script for <head>, so the theme is set before first paint.
 * It only reads the cookies and sets data-theme and data-look on <html>. A forced theme or
 * another look also updates the theme-color meta tags once the document has loaded.
 */
export const THEME_INIT_SCRIPT = [
  "(function(){try{",
  `var m=document.cookie.match(/(?:^|;\\s*)${THEME_COOKIE}=([^;]*)/);`,
  'var t=m?m[1]:"system";',
  'if(t!=="light"&&t!=="dark"){t="system"}',
  `var g=/(?:^|;\\s*)${LOOK_COOKIE}=glass(?:;|$)/.test(document.cookie);`,
  "var d=document.documentElement.dataset;d.theme=t;d.look=g?\"glass\":\"classic\";",
  'if(t!=="system"||g){document.addEventListener("DOMContentLoaded",function(){',
  `var c=g?${JSON.stringify(THEME_COLORS.glass)}:${JSON.stringify(THEME_COLORS.classic)};`,
  'document.querySelectorAll(\'meta[name="theme-color"]\').forEach(function(e){',
  'e.setAttribute("content",c[t!=="system"?t:e.media.indexOf("dark")>=0?"dark":"light"])})',
  "})}",
  "}catch(e){}})();",
].join("");
