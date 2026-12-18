import { DaySwitcher } from "@/components/screens/DaySwitcher";
import { NightRings } from "@/components/screens/NightRings";
import { DAYS_AHEAD, DAYS_BACK, dayHref, dayLabel, dayOffset, dayWord } from "@/lib/days";
import { nightRings } from "@/lib/rings";
import { addDays } from "@/lib/schedule";
import type { TodayContext } from "@/lib/today-server";

/** The "‹ Today ›" switcher for the day `date`, limited to a week back and a week ahead. */
export function DayNav({ ctx, date }: { ctx: TodayContext; date: string }) {
  const offset = dayOffset(ctx.today, date);
  const prev = offset > -DAYS_BACK ? addDays(date, -1) : null;
  const next = offset < DAYS_AHEAD ? addDays(date, 1) : null;
  return (
    <DaySwitcher
      label={dayLabel(ctx.today, date)}
      prevHref={prev === null ? null : dayHref(ctx.today, prev)}
      nextHref={next === null ? null : dayHref(ctx.today, next)}
      prevLabel={prev === null ? null : dayLabel(ctx.today, prev)}
      nextLabel={next === null ? null : dayLabel(ctx.today, next)}
    />
  );
}

function ringsFooter(ctx: TodayContext, date: string, hasData: boolean): string {
  const offset = dayOffset(ctx.today, date);
  if (offset > 0) {
    return offset === 1 ? "Fills in tomorrow morning." : `Fills in on ${dayWord(ctx.today, date)} morning.`;
  }
  if (!ctx.healthConnected) return "Connect Apple Health in Settings to fill these in.";
  if (offset < 0) return hasData ? "From Apple Health." : "No Apple Health data for this night.";
  return ctx.healthLastReceived !== null ? `From Apple Health, ${ctx.healthLastReceived}.` : "Waiting for Apple Health.";
}

/** The "Last night" rings for the night that ends on `date`. Empty on days still to come. */
export function DayRings({ ctx, date }: { ctx: TodayContext; date: string }) {
  const future = dayOffset(ctx.today, date) > 0;
  const rings = nightRings(date, future ? [] : ctx.samples);
  const hasData = rings.some((ring) => ring.value !== "–");
  return <NightRings rings={rings} footer={ringsFooter(ctx, date, hasData)} />;
}
