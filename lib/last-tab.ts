const KEY = "hit_last_tab";

/** Remembers which tab is open, so Back in Settings returns there. */
export function rememberTab(href: string): void {
  try {
    window.sessionStorage.setItem(KEY, href);
  } catch {
    // Without storage, Back goes to Today.
  }
}

export function lastTab(): string {
  try {
    const href = window.sessionStorage.getItem(KEY);
    return href !== null && /^\/(today|plan|progress|muscles|goals)$/.test(href) ? href : "/today";
  } catch {
    return "/today";
  }
}
