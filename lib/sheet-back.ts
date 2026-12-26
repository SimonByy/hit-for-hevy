/**
 * Lets the Android back button close an open sheet instead of leaving the page.
 *
 * While a sheet is open there is one extra step in the history, at the same address. Back removes that step, and that
 * closes the sheet. Closed another way, or left for another page, the step is taken out first.
 *
 * The router must not react to that: it would restore an older page state, or drop a navigation that just started.
 * It skips a popstate without a state, so the page's own step holds EMPTY for as long as the extra one exists.
 *
 * iPhones have no back button, so nothing changes there. Browsers without the Navigation API keep the old behavior.
 */

type NavigateEvent = Event & {
  navigationType: string;
  canIntercept: boolean;
  destination: { key: string };
  intercept: (options: { scroll: "manual"; focusReset: "manual" }) => void;
};
type Navigation = EventTarget & { currentEntry: { key: string } | null };
type Write = (data: unknown, unused: string, url?: string | URL | null) => void;

const navigationOf = () => (window as unknown as { navigation?: Navigation }).navigation;
const keyNow = () => navigationOf()?.currentEntry?.key;

/** Falsy, so the router skips it, and still ours to recognize. */
const EMPTY = false;

/** What closes each open sheet, the top one last. */
const sheets: (() => void)[] = [];
/** The extra step, the page's own step below it, and the router's state for that one. */
let step: { key: string | undefined; base: string | undefined; state: unknown } | null = null;
/** Taking the step out takes a moment. What the router writes in the meantime waits for it. */
let leaving = false;
let waiting: (() => void)[] = [];
let undoPatch = () => {};

function addStep() {
  const { history } = window;
  // The browser's own functions: the router replaced the ones on `history`.
  const { pushState, replaceState } = History.prototype;
  const state: unknown = history.state;
  const base = keyNow();
  replaceState.call(history, EMPTY, "");
  pushState.call(history, state, "");
  step = { key: keyNow(), base, state };

  const patch = (name: "pushState" | "replaceState") => {
    const write = history[name];
    const patched: Write = (...args) => {
      const url = args[2] == null ? location.href : new URL(args[2], location.href).href;
      const samePage = name === "replaceState" && url === location.href;
      if (step === null || (!leaving && (samePage || keyNow() !== step.key))) return write.apply(history, args);
      waiting.push(() => history[name](...args));
      leave();
    };
    history[name] = patched;
    return () => {
      if (history[name] === patched) history[name] = write;
    };
  };
  const undo = [patch("pushState"), patch("replaceState")];
  window.addEventListener("popstate", onPopState);
  navigationOf()?.addEventListener("navigate", onNavigate);
  undoPatch = () => {
    undo.forEach((run) => run());
    window.removeEventListener("popstate", onPopState);
    navigationOf()?.removeEventListener("navigate", onNavigate);
  };
}

function leave() {
  if (leaving) return;
  leaving = true;
  window.history.back();
}

function onNavigate(event: Event) {
  const { navigationType, canIntercept, destination } = event as NavigateEvent;
  if (step === null || navigationType !== "traverse" || destination.key !== step.base) return;
  step.state = window.history.state;
  // The page stays, so its scroll position and focus stay too.
  if (canIntercept) (event as NavigateEvent).intercept({ scroll: "manual", focusReset: "manual" });
}

function onPopState() {
  if (step === null) return;
  const own = keyNow() === step.base;
  const byUser = !leaving;
  if (own) History.prototype.replaceState.call(window.history, step.state, "");
  step = null;
  leaving = false;
  undoPatch();
  const late = waiting;
  waiting = [];
  late.forEach((write) => write());
  // Back twice in a row passes our step: the router handles that.
  if (!own) return;
  if (byUser) sheets.at(-1)?.();
  // A sheet that is still open (busy, or opened just now) needs a step again.
  setTimeout(settle);
}

/** Makes the history match what is open. */
function settle() {
  if (leaving) return;
  if (sheets.length > 0 && step === null) addStep();
  else if (sheets.length === 0 && step !== null && keyNow() === step.key) leave();
}

// Reloading with a sheet open leaves EMPTY behind. Back on that step, a fresh load gives the router its state again.
if (typeof window !== "undefined") {
  window.addEventListener("popstate", (event) => {
    if (step === null && event.state === EMPTY) window.location.reload();
  });
}

/** Call when a sheet opens. Returns what to call when it closed. */
export function closeOnBack(close: () => void): () => void {
  if (!/Android/i.test(navigator.userAgent) || keyNow() === undefined) return () => {};
  sheets.push(close);
  settle();
  return () => {
    sheets.splice(sheets.indexOf(close), 1);
    // Not at once: React's Strict Mode closes and opens again, and one sheet can follow another.
    queueMicrotask(settle);
  };
}
