import { ImageResponse } from "next/og";
import { BadgeShapes } from "@/lib/logo";

/** The small icon in the Android status bar. Android only looks at what is see-through, so there is no background. */
export function GET() {
  return new ImageResponse(
    (
      <svg width={96} height={96} viewBox="8 8 84 84" xmlns="http://www.w3.org/2000/svg">
        {BadgeShapes()}
      </svg>
    ),
    { width: 96, height: 96 },
  );
}
