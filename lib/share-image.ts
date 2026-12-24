import type { ShareCard } from "@/lib/share";

/** Draws the picture on the phone itself, so nothing about the workout leaves it before the user shares it. */

const W = 1080;
const H = 1350;
const PAD = 84;
const BLUE = "#3B9DFF";
const FONT = '-apple-system, "SF Pro Display", system-ui, "Segoe UI", Roboto, sans-serif';
const DIM = "rgba(235,242,255,0.66)";

type Ctx = CanvasRenderingContext2D;

function glow(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

function disc(c: Ctx, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = color;
  c.fill();
}

/** The logo of lib/logo.tsx, in a box of `size`. */
function logo(c: Ctx, x: number, y: number, size: number) {
  const u = size / 100;
  box(c, x + 10 * u, y + 46 * u, 80 * u, 8 * u, 4 * u, "#FFFFFF");
  box(c, x + 16 * u, y + 31 * u, 9 * u, 38 * u, 3 * u, "#FFFFFF");
  box(c, x + 75 * u, y + 31 * u, 9 * u, 38 * u, 3 * u, "#FFFFFF");
  disc(c, x + 50 * u, y + 50 * u, 23 * u, "#12202F");
  disc(c, x + 50 * u, y + 50 * u, 19 * u, BLUE);
  disc(c, x + 50 * u, y + 50 * u, 12 * u, "#FFFFFF");
  disc(c, x + 50 * u, y + 50 * u, 5.5 * u, BLUE);
}

/** Text that never gets wider than `max`: smaller first, then cut off with an ellipsis. */
function text(c: Ctx, value: string, x: number, y: number, max: number, style: { size: number; min?: number; weight?: number; color?: string; align?: CanvasTextAlign }) {
  const { size, min = size, weight = 600, color = "#FFFFFF", align = "left" } = style;
  c.textAlign = align;
  c.fillStyle = color;
  let now = size;
  const measure = (s: string) => {
    c.font = `${weight} ${now}px ${FONT}`;
    return c.measureText(s).width;
  };
  while (now > min && measure(value) > max) now -= 2;
  let shown = value;
  if (measure(shown) > max) {
    const letters = [...value];
    while (letters.length > 1 && measure(`${letters.join("").trimEnd()}…`) > max) letters.pop();
    shown = `${letters.join("").trimEnd()}…`;
  }
  c.fillText(shown, x, y);
}

export async function shareImage(card: ShareCard): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (c === null) throw new Error("No canvas");
  c.textBaseline = "alphabetic";

  c.fillStyle = "#0B1420";
  c.fillRect(0, 0, W, H);
  glow(c, 120, 60, 900, "rgba(30,110,200,0.60)");
  glow(c, 1040, 760, 760, "rgba(20,160,150,0.36)");
  glow(c, 180, 1330, 640, "rgba(40,90,220,0.34)");
  // A big bullseye that runs off the corner.
  for (const [r, a] of [[430, 0.05], [310, 0.06], [190, 0.08], [80, 0.12]] as const) disc(c, W - 60, 120, r, `rgba(255,255,255,${a})`);

  logo(c, PAD - 10, 64, 104);
  text(c, "HIT for Hevy", PAD + 112, 130, 600, { size: 40, weight: 700 });

  text(c, card.kicker, PAD, 300, W - 2 * PAD, { size: 40, weight: 500, color: DIM });
  text(c, card.headline, PAD, 420, W - 2 * PAD, { size: 124, min: 68, weight: 800 });

  const gap = 24;
  const wide = (W - 2 * PAD - gap * (card.stats.length - 1)) / Math.max(1, card.stats.length);
  card.stats.forEach(({ value, label }, i) => {
    const x = PAD + i * (wide + gap);
    box(c, x, 486, wide, 176, 40, "rgba(255,255,255,0.11)");
    text(c, value, x + 34, 578, wide - 60, { size: 64, min: 36, weight: 700 });
    text(c, label, x + 34, 628, wide - 60, { size: 32, min: 24, weight: 500, color: DIM });
  });

  if (card.rows.length > 0) {
    const row = 98;
    const top = 694;
    box(c, PAD, top, W - 2 * PAD, card.rows.length * row, 40, "rgba(255,255,255,0.11)");
    card.rows.forEach(({ title, value, pr }, i) => {
      const y = top + i * row;
      if (i > 0) box(c, PAD + 34, y, W - 2 * PAD - 68, 2, 0, "rgba(255,255,255,0.12)");
      let right = W - PAD - 34;
      if (card.rows.some((other) => other.pr)) {
        if (pr) {
          box(c, right - 70, y + 28, 70, 42, 12, BLUE);
          text(c, "PR", right - 35, y + 60, 60, { size: 30, weight: 800, color: "#06121F", align: "center" });
        }
        right -= 94;
      }
      text(c, value, right, y + 62, 330, { size: 38, min: 28, weight: 600, align: "right" });
      const used = Math.min(330, c.measureText(value).width);
      text(c, title, PAD + 34, y + 62, right - used - 30 - (PAD + 34), { size: 38, min: 30, weight: 500 });
    });
    if (card.more > 0) text(c, `+${card.more} more`, PAD + 34, top + card.rows.length * row + 48, 400, { size: 30, weight: 500, color: DIM });
  }

  text(c, "hit-for-hevy.vercel.app", PAD, H - 72, 700, { size: 32, weight: 500, color: DIM });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (blob === null) throw new Error("No picture");
  const file = card.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workout";
  return new File([blob], `hit-${file}.png`, { type: "image/png" });
}
