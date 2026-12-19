import { HeartPulse, Moon, Trash2, type LucideIcon } from "lucide-react";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { Row } from "@/components/ui/Row";

const POINTS: readonly { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Moon, title: "Sleep and recovery", text: "Sleep, heart rate variability and resting heart rate." },
  { icon: HeartPulse, title: "Only for your targets", text: "Compared only with your own last 28 days." },
  { icon: Trash2, title: "Yours to delete", text: "Kept 60 days. Disconnect deletes it all." },
];

/** What sleep data is used for, and the choice between iPhone and Android. `base` holds the two guides. */
export function HealthDeviceChoice({ base }: { base: "/onboarding/health" | "/settings/health" }) {
  return (
    <>
      <InsetGroup>
        {POINTS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex min-h-[44px] items-start gap-3 px-4 py-[11px]">
            <Icon size={24} strokeWidth={2} className="mt-0.5 shrink-0 text-secondary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[17px] leading-[22px] text-label">{title}</p>
              <p className="text-[13px] leading-[18px] text-secondary">{text}</p>
            </div>
          </div>
        ))}
      </InsetGroup>
      <InsetGroup
        header="Which phone do you have?"
        footer="Optional. Without it, HIT works the same and you can tell it how you feel. This is not medical advice."
      >
        <Row label="iPhone" value="Apple Health" href={`${base}/iphone`} chevron />
        <Row label="Android" value="Health Connect" href={`${base}/android`} chevron />
      </InsetGroup>
    </>
  );
}
