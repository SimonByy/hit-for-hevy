import { BODY_BOX, BODY_OUTLINE, BODY_VIEWS } from "@/lib/body-map";
import { BODY_MUSCLES, STATUS_COLOR, STATUS_LABEL, type BodyMuscle, type Freshness, type MuscleState } from "@/lib/freshness";

/** A line pattern over the color, so that a status can be told without seeing color. Fresh stays plain. */
const PATTERN: Record<Freshness, string | null> = { fresh: null, almost: "url(#muscle-almost)", not_ready: "url(#muscle-not-ready)" };

type Props = { muscles: Record<BodyMuscle, MuscleState>; onOpen: (muscle: BodyMuscle) => void };

/** The front on the left, the back on the right. Every muscle is a button. */
export function BodyMap({ muscles, onOpen }: Props) {
  return (
    <div className="mx-auto flex max-w-[420px] justify-center gap-1">
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <pattern id="muscle-almost" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V5" stroke="var(--body-line)" strokeWidth="2.4" />
          </pattern>
          <pattern id="muscle-not-ready" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V5M0 0H5" stroke="var(--body-line)" strokeWidth="2.4" />
          </pattern>
        </defs>
      </svg>
      <Figure side="front" muscles={muscles} onOpen={onOpen} />
      <Figure side="back" muscles={muscles} onOpen={onOpen} />
    </div>
  );
}

function Figure({ side, muscles, onOpen }: Props & { side: "front" | "back" }) {
  const shapes = BODY_VIEWS[side];
  return (
    <figure className="min-w-0 flex-1">
      <svg viewBox={`0 0 ${BODY_BOX.width} ${BODY_BOX.height}`} role="group" aria-label={side === "front" ? "Front of the body" : "Back of the body"} className="block w-full">
        <path d={BODY_OUTLINE} fill="var(--body)" />
        {/* Under the muscles: a wider touch area around each of them. */}
        {shapes.map(({ muscle, path }) => (
          <path key={muscle} d={path} fill="none" stroke="transparent" strokeWidth="14" pointerEvents="stroke" onClick={() => onOpen(muscle)} />
        ))}
        {shapes.map(({ muscle, path }) => {
          const { status, percent } = muscles[muscle];
          const pattern = PATTERN[status];
          // On both sides: one stop for the keyboard and the screen reader is enough.
          const again = side === "back" && BODY_VIEWS.front.some((shape) => shape.muscle === muscle);
          const button = again
            ? { "aria-hidden": true as const }
            : {
                role: "button",
                tabIndex: 0,
                "aria-label": `${BODY_MUSCLES[muscle]}: ${STATUS_LABEL[status].toLowerCase()}, ${Math.round(percent)}% fresh`,
                onKeyDown: (event: React.KeyboardEvent) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  onOpen(muscle);
                },
              };
          return (
            <g key={muscle} {...button} data-muscle={muscle} onClick={() => onOpen(muscle)} className="muscle cursor-pointer">
              <path d={path} fill={STATUS_COLOR[status]} />
              {pattern ? <path d={path} fill={pattern} /> : null}
            </g>
          );
        })}
      </svg>
      <figcaption className="pt-1 text-center text-[13px] leading-[18px] text-secondary">{side === "front" ? "Front" : "Back"}</figcaption>
    </figure>
  );
}

/** The color and pattern of a status, next to its name. */
export function StatusSwatch({ status }: { status: Freshness }) {
  const pattern = PATTERN[status];
  return (
    <svg width="16" height="16" aria-hidden="true" className="shrink-0">
      <rect width="16" height="16" rx="4" fill={STATUS_COLOR[status]} />
      {pattern ? <rect width="16" height="16" rx="4" fill={pattern} /> : null}
    </svg>
  );
}
