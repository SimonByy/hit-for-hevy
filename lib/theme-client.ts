import {
  LOOK_COOKIE,
  THEME_COLORS,
  THEME_COOKIE,
  THEME_MAX_AGE_SECONDS,
  parseLook,
  parseTheme,
  type Look,
  type Theme,
} from "@/lib/theme";

// Browser-only helpers. Import from client components only.

const listeners = new Set<() => void>();

/** The preference stored in the cookie. Falls back to "system" when there is none. */
export function readThemeCookie(): Theme {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${THEME_COOKIE}=([^;]*)`));
  return parseTheme(match?.[1]);
}

/** The look stored in the cookie. Falls back to "classic" when there is none. */
export function readLookCookie(): Look {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${LOOK_COOKIE}=([^;]*)`));
  return parseLook(match?.[1]);
}

/** For useSyncExternalStore. Called after every change of the theme or the look. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Saves the preference on this device and applies it at once. */
export function setThemePreference(theme: Theme): void {
  save(THEME_COOKIE, theme);
}

/** Saves the look on this device and applies it at once. */
export function setLookPreference(look: Look): void {
  save(LOOK_COOKIE, look);
}

function save(cookie: string, value: string): void {
  document.cookie = `${cookie}=${value}; Path=/; Max-Age=${THEME_MAX_AGE_SECONDS}; SameSite=Lax`;
  applyAppearance(readThemeCookie(), readLookCookie());
  for (const listener of listeners) {
    listener();
  }
}

/** Sets data-theme and data-look on <html> and keeps the theme-color meta tags in step. */
function applyAppearance(theme: Theme, look: Look): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.look = look;
  const colors = THEME_COLORS[look];
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  for (const meta of metas) {
    // System: each tag keeps the colour for its own media query.
    const scheme = theme !== "system" ? theme : meta.media.includes("dark") ? "dark" : "light";
    meta.content = colors[scheme];
  }
}
