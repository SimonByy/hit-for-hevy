import { THEME_COLORS, THEME_COOKIE, THEME_MAX_AGE_SECONDS, parseTheme, type Theme } from "@/lib/theme";

// Browser-only helpers. Import from client components only.

const listeners = new Set<() => void>();

/** The preference stored in the cookie. Falls back to "system" when there is none. */
export function readThemeCookie(): Theme {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${THEME_COOKIE}=([^;]*)`));
  return parseTheme(match?.[1]);
}

/** For useSyncExternalStore. Called after every change made through setThemePreference. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Saves the preference on this device and applies it at once. */
export function setThemePreference(theme: Theme): void {
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=${THEME_MAX_AGE_SECONDS}; SameSite=Lax`;
  applyTheme(theme);
  for (const listener of listeners) {
    listener();
  }
}

/** Sets data-theme on <html> and keeps the theme-color meta tags in step. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  for (const meta of metas) {
    if (theme === "light") {
      meta.content = THEME_COLORS.light;
    } else if (theme === "dark") {
      meta.content = THEME_COLORS.dark;
    } else {
      // System: each tag keeps the colour for its own media query.
      meta.content = meta.media.includes("dark") ? THEME_COLORS.dark : THEME_COLORS.light;
    }
  }
}
