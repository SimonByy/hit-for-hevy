/** Rules of the morning reminder, without server or browser. */

/** A reminder that could not be sent in time is dropped after this long: it is about the morning. */
const WINDOW_MINUTES = 120;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** "07:05", the time of an instant in the given time zone. */
export function localTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
}

/** Whether the reminder of today has to be handled now: its time has come, not long ago, and not handled yet. */
export function isDue(reminder: { time: string; sentOn: string | null }, now: { date: string; time: string }): boolean {
  if (reminder.sentOn === now.date) return false;
  const late = minutesOf(now.time) - minutesOf(reminder.time);
  return late >= 0 && late <= WINDOW_MINUTES;
}

/** Turned on or changed after the time of today: the first one comes tomorrow. */
export function handledOn(time: string, now: { date: string; time: string }): string | null {
  return minutesOf(now.time) >= minutesOf(time) ? now.date : null;
}

/** The push services of the browsers. A subscription comes from the client, and HIT only ever posts to these. */
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

export function isPushService(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && url.port === "" && url.username === "" && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

/** The text of the reminder. */
export function reminderText(title: string): { title: string; body: string } {
  return { title: `${title.trim() || "Your workout"} is ready`, body: "Check out today's workout!" };
}
