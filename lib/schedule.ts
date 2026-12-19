/** Calendar math on YYYY-MM-DD dates. */

/** ISO weekday (1 = Monday ... 7 = Sunday) of a YYYY-MM-DD date, UTC math. */
export function isoWeekdayOf(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** The YYYY-MM-DD date n days after `date`, UTC math. */
export function addDays(date: string, n: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + n)).toISOString().slice(0, 10);
}
