import { ImageResponse } from "next/og";

/**
 * App icon: an arrow in the bullseye ("Hit your next target"). Flat, no gradient, no Hevy marks:
 * near-black background, accent-blue rings, white arrow with fletching.
 */
export function iconImage(size: number): ImageResponse {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0B0B0F" }}>
        <svg width={size} height={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
          <circle cx="44" cy="56" r="28" fill="none" stroke="#0A84FF" strokeWidth="7" />
          <circle cx="44" cy="56" r="14" fill="none" stroke="#0A84FF" strokeWidth="5.5" />
          <line x1="47" y1="53" x2="79" y2="21" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M44 56 L54 52.5 L47.5 46 Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
          <line x1="79" y1="21" x2="79" y2="10" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <line x1="79" y1="21" x2="90" y2="21" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <line x1="72" y1="28" x2="72" y2="17" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <line x1="72" y1="28" x2="83" y2="28" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
