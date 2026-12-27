import type { BodyMuscle } from "@/lib/freshness";

/**
 * Our own drawing of a body, front and back, in a box of 180 x 424. Points are for one half: x is the distance from
 * the middle, and the other half is its mirror image. `smooth` draws a round line through them.
 */
export const BODY_BOX = { width: 180, height: 424 };
type Points = readonly (readonly [number, number])[];
const MIDDLE = BODY_BOX.width / 2;

const n = (value: number) => Math.round(value * 10) / 10;

/** A closed curve through all points (Catmull-Rom, as cubic curves). */
function smooth(points: Points, side: 1 | -1 = 1): string {
  const at = (i: number) => {
    const [x, y] = points[(i + points.length) % points.length] as readonly [number, number];
    return [MIDDLE + side * x, y] as const;
  };
  const start = at(0);
  const curves = points.map((_, i) => {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const pull = 6;
    return `C${n(b[0] + (c[0] - a[0]) / pull)} ${n(b[1] + (c[1] - a[1]) / pull)} ${n(c[0] - (d[0] - b[0]) / pull)} ${n(c[1] - (d[1] - b[1]) / pull)} ${n(c[0])} ${n(c[1])}`;
  });
  return `M${n(start[0])} ${n(start[1])}${curves.join("")}Z`;
}

const bothSides = (points: Points) => smooth(points) + smooth(points, -1);

const OUTLINE: Points = [
  [0, 6], [11, 9], [16, 22], [14, 38], [9, 48], [10, 58], [24, 66], [42, 71], [54, 84], [58, 106], [62, 130], [68, 150],
  [73, 174], [78, 196], [83, 212], [80, 226], [73, 227], [69, 212], [62, 194], [54, 172], [49, 150], [45, 130], [41, 118],
  [40, 138], [36, 160], [35, 178], [40, 198], [45, 222], [45, 250], [41, 280], [36, 304], [36, 324], [37, 344], [32, 372],
  [27, 396], [31, 411], [26, 418], [13, 417], [14, 399], [14, 372], [11, 346], [13, 322], [13, 302], [9, 272], [5, 244], [1, 228],
];
export const BODY_OUTLINE = smooth([...OUTLINE, ...OUTLINE.slice(1).reverse().map(([x, y]) => [-x, y] as const)]);

const SHAPES: { front: Partial<Record<BodyMuscle, readonly Points[]>>; back: Partial<Record<BodyMuscle, readonly Points[]>> } = {
  front: {
    traps: [[[9, 55], [13, 63], [27, 68], [18, 71], [6, 69]]],
    shoulders: [[[31, 71], [43, 74], [52, 86], [55, 103], [48, 105], [41, 93], [35, 81]]],
    chest: [[[2, 77], [14, 74], [28, 75], [37, 86], [40, 100], [33, 111], [18, 116], [3, 111]]],
    biceps: [[[43, 109], [50, 109], [56, 124], [60, 141], [55, 148], [49, 138], [45, 123]]],
    forearms: [[[52, 153], [61, 147], [67, 162], [72, 182], [76, 200], [71, 203], [63, 186], [56, 169]]],
    abdominals: [
      [[1.5, 120], [15, 121], [17, 131], [14, 139], [1.5, 139]],
      [[1.5, 142], [15, 142], [17, 151], [14, 160], [1.5, 160]],
      [[1.5, 163], [14, 163], [16, 178], [11, 198], [1.5, 210]],
      [[22, 119], [36, 112], [37, 135], [32, 158], [33, 176], [36, 191], [27, 193], [20, 184], [21, 150]],
    ],
    abductors: [[[37, 195], [42, 210], [44, 230], [41, 246], [37, 228], [33, 210]]],
    adductors: [[[4, 226], [12, 214], [17, 232], [16, 252], [13, 274], [9, 256]]],
    quadriceps: [
      [[20, 209], [30, 207], [36, 230], [40, 252], [38, 274], [33, 292], [28, 278], [23, 250], [20, 228]],
      [[19, 246], [25, 272], [29, 296], [24, 304], [16, 302], [14, 286], [17, 266]],
    ],
    calves: [[[30, 316], [34, 330], [34, 346], [29, 370], [26, 380], [25, 358], [26, 334]], [[15, 322], [20, 336], [21, 358], [19, 376], [15, 360], [13, 342]]],
  },
  back: {
    traps: [[[1, 50], [8, 56], [14, 64], [28, 69], [18, 82], [9, 102], [1, 128]]],
    shoulders: [[[32, 71], [44, 74], [53, 87], [55, 103], [47, 104], [38, 92], [27, 82]]],
    upper_back: [[[21, 84], [30, 87], [39, 98], [38, 108], [26, 111], [11, 112], [14, 98]]],
    lats: [[[9, 115], [24, 114], [39, 111], [38, 134], [33, 154], [24, 168], [13, 152], [4, 132]]],
    lower_back: [[[2, 138], [10, 154], [21, 171], [20, 186], [10, 190], [2, 194]]],
    triceps: [[[43, 108], [53, 106], [58, 123], [61, 141], [55, 149], [49, 138], [45, 123]]],
    forearms: [[[52, 153], [61, 147], [67, 162], [72, 182], [76, 200], [71, 203], [63, 186], [56, 169]]],
    abductors: [[[34, 180], [39, 196], [44, 216], [45, 236], [41, 240], [38, 214], [32, 194]]],
    glutes: [[[2, 199], [14, 192], [28, 194], [36, 210], [38, 226], [27, 238], [11, 237], [2, 229]]],
    adductors: [[[3, 236], [9, 241], [10, 258], [12, 276], [8, 262]]],
    hamstrings: [
      [[13, 242], [23, 243], [24, 264], [22, 288], [18, 303], [14, 296], [15, 270]],
      [[27, 243], [39, 236], [41, 256], [37, 282], [33, 302], [27, 294], [27, 266]],
    ],
    calves: [[[13, 320], [22, 315], [23, 340], [22, 366], [16, 364], [12, 344]], [[26, 315], [34, 320], [36, 342], [32, 362], [26, 368], [26, 340]]],
  },
};

type Shape = { muscle: BodyMuscle; path: string };
const drawn = (shapes: (typeof SHAPES)["front"]): Shape[] =>
  (Object.entries(shapes) as [BodyMuscle, readonly Points[]][]).map(([muscle, parts]) => ({ muscle, path: parts.map(bothSides).join("") }));

export const BODY_VIEWS: { front: Shape[]; back: Shape[] } = { front: drawn(SHAPES.front), back: drawn(SHAPES.back) };
