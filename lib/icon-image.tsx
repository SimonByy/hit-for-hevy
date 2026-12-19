import { ImageResponse } from "next/og";
import { LOGO_BACKGROUND, LogoShapes } from "@/lib/logo";

/** App icon as a full square; phones round the corners themselves. */
export function iconImage(size: number): ImageResponse {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: LOGO_BACKGROUND }}>
        <svg width={size} height={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
          {LogoShapes()}
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
