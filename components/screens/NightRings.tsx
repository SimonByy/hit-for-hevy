import { InsetGroup } from "@/components/ui/InsetGroup";
import { Ring } from "@/components/ui/Ring";
import type { Ring as RingData, RingMetric } from "@/lib/rings";

const COLORS: Record<RingMetric, string> = {
  sleep: "var(--ring-sleep)",
  hrv: "var(--ring-hrv)",
  rhr: "var(--ring-rhr)",
};

/** "Last night": sleep, HRV and resting heart rate as rings with their values and a plain note. */
export function NightRings({ rings, footer }: { rings: RingData[]; footer: string }) {
  return (
    <InsetGroup header="Last night" footer={footer}>
      {rings.map((ring) => (
        <div key={ring.metric} className="flex min-h-[44px] items-center gap-3 px-4 py-[11px] text-[17px]">
          <Ring fill={ring.fill} color={COLORS[ring.metric]} />
          <span className="min-w-0 flex-1 text-label">{ring.label}</span>
          <span className="tnum text-right text-secondary">
            {ring.value}
            {ring.note !== null && ring.value !== "–" ? <span className="block text-[13px] leading-[16px]">{ring.note}</span> : null}
          </span>
        </div>
      ))}
    </InsetGroup>
  );
}
