import { InsetGroup } from "@/components/ui/InsetGroup";
import { Ring } from "@/components/ui/Ring";
import type { Ring as RingData, RingMetric } from "@/lib/rings";

const COLORS: Record<RingMetric, string> = {
  sleep: "var(--ring-sleep)",
  hrv: "var(--ring-hrv)",
  rhr: "var(--ring-rhr)",
};

/** "Last night": three rings side by side, the name inside and the value below. */
export function NightRings({ rings, footer }: { rings: RingData[]; footer: string }) {
  return (
    <InsetGroup header="Last night" footer={footer}>
      <ul className="grid grid-cols-3 px-2 py-4">
        {rings.map((ring) => (
          <li key={ring.metric} className="flex min-w-0 flex-col items-center text-center">
            <Ring fill={ring.fill} color={COLORS[ring.metric]}>
              <span className="text-[15px] font-medium text-label" aria-hidden="true">
                {ring.label}
              </span>
            </Ring>
            <span className="sr-only">{ring.name}</span>
            <span className="tnum mt-2 text-[17px] leading-[22px] font-semibold text-label">{ring.value}</span>
            <span className="min-h-[16px] text-[13px] leading-[16px] text-secondary">{ring.value === "–" ? "" : ring.note}</span>
          </li>
        ))}
      </ul>
    </InsetGroup>
  );
}
