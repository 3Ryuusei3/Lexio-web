/**
 * INFINITO's map (components/arcade/ArcadeMap): where each level stands, and
 * the landscape of each era with its colours. Everything in `em`s of the map
 * (drawings: 10 units per em), so it can be tested without a screen.
 */
import { eraOf } from "./eras";

interface Biome {
  /** Its levels once passed, and its sign */
  color: string;
  /** On the map: the sky's top and bottom, the ridge, what is in front */
  map: [string, string, string, string];
  /** Behind the page (scenes/scenes.ts): the sky's two colours and three
   *  grounds, far to near; what shines there */
  page: { colors: [string, string, string, string, string]; glow: string; stars?: boolean };
}
/** Ten lands, one per era; from era 11, the same ones at dead of night
 *  (asked for by the user: six came round again too soon). No purple: the
 *  game's own, the map would melt into the box */
const BIOMES: Biome[] = [
  // 1. Hills
  { color: "#ffcc1f", map: ["#3a1a10", "#b5651d", "#e0a021", "#96600f"], page: { colors: ["#26121f", "#74421f", "#5f3516", "#4c2a11", "#38200d"], glow: "#ffcc1f" } },
  // 2. A pine wood
  { color: "#2fd35a", map: ["#03272b", "#0e6b4c", "#1fa650", "#0d6638"], page: { colors: ["#071f28", "#175345", "#12463a", "#0d382e", "#082a22"], glow: "#6df08f" } },
  // 3. Mountains
  { color: "#4f9dff", map: ["#06183f", "#1b57b0", "#4f9dff", "#2a63bd"], page: { colors: ["#0a1536", "#234f86", "#1d4374", "#17365f", "#102848"], glow: "#8cc0ff" } },
  // 4. The sea
  { color: "#1fd0c8", map: ["#04303d", "#0f8591", "#1fc4bd", "#0c7f86"], page: { colors: ["#072432", "#18606a", "#13525c", "#0e444d", "#09343c"], glow: "#7fe0d0" } },
  // 5. The canyon
  { color: "#ff9d3d", map: ["#3b1508", "#b34a1c", "#f5802f", "#a3461a"], page: { colors: ["#28121a", "#7c4022", "#68341b", "#542914", "#3e1e0f"], glow: "#ffcc1f" } },
  // 6. A city
  { color: "#ff5a4d", map: ["#35060f", "#a3232f", "#f0524a", "#9c2630"], page: { colors: ["#260a18", "#6f2a34", "#5d222c", "#4a1a24", "#37121b"], glow: "#ff9d8a" } },
  // 7. Giant mushrooms
  { color: "#b9e03c", map: ["#1c270a", "#5f7a1a", "#a3c62e", "#5c7a1c"], page: { colors: ["#141f10", "#526628", "#435421", "#34431a", "#263212"], glow: "#dcf58a" } },
  // 8. Ice
  { color: "#9fe3ff", map: ["#0a2740", "#3b86a8", "#93d8f2", "#3f8fb0"], page: { colors: ["#08233f", "#3a86a8", "#3a7f9e", "#2b6a88", "#1a4a66"], glow: "#d4f5ff" } },
  // 9. Volcanoes
  { color: "#ff6f2e", map: ["#210907", "#8a2a10", "#d9481c", "#6b1f10"], page: { colors: ["#1c0c14", "#63261c", "#4a1e1c", "#371619", "#270f13"], glow: "#ff7a2a" } },
  // 10. The moon
  { color: "#b4c8ea", map: ["#070f26", "#2b4270", "#a3b8dc", "#566c96"], page: { colors: ["#070d1e", "#2c3d60", "#364a6e", "#2e4061", "#25344f"], glow: "#cfdcf4", stars: true } },
];
export const BIOME_COUNT = BIOMES.length;
const cycle = (era: number) => (Math.max(1, era) - 1) % BIOMES.length;
export const isDarkEra = (era: number) => era > BIOMES.length;
export const biomeOf = (era: number) => ({ ...BIOMES[cycle(era)], index: cycle(era) });
export const eraColor = (era: number) => BIOMES[cycle(era)].color;
export type SceneLayer = 0 | 1 | 2 | 3;

/** A mix of two colours, straight (a level still to do: its era, almost out) */
export const mixHex = (a: string, b: string, k: number) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export const eraOffColor = (era: number) => mixHex(eraColor(era), "#0c0a1c", 0.74);

// ── Where things are ──────────────────────────────────────────────────────
const LEVEL_GAP = 12;
/** From an era to the next, more than from a level to the next */
const ERA_GAP = 9;
export const levelX = (level: number) => level * LEVEL_GAP + (eraOf(level) - 1) * ERA_GAP;
/** How high each level of an era is: every land has its own way up and down
 *  (never over 5.2, the retos' ribbon is there) */
const HEIGHTS = [
  [5.7, 5.2, 5.9],
  [5.3, 5.8, 5.4],
  [5.9, 5.2, 5.6],
  [5.6, 5.9, 5.3],
  [5.2, 5.9, 5.5],
  [5.8, 5.5, 5.2],
  [5.4, 5.2, 6],
  [5.9, 5.3, 5.7],
  [5.5, 5.9, 5.2],
  [5.2, 5.7, 5.9],
];
export const levelY = (level: number) => HEIGHTS[cycle(eraOf(level))][(level - 1) % 3];
/** The first level of an era, and where its sign stands */
const firstOf = (era: number) => era * 3 - 2;
export const signX = (era: number) => levelX(firstOf(era)) - (era > 1 ? (LEVEL_GAP + ERA_GAP) / 2 : 8);

/** Half of what a low, wide window can show, in ems (the box is 81 rem at
 *  most, and an em at least 0.5625 rem: arcadeMap.scss) */
export const HALF_VIEW = 72;
/** What is drawn around a level: three eras to each side, and ground enough
 *  before the first one and after the last */
export function mapWindow(level: number) {
  const era = eraOf(level);
  const from = Math.max(1, era - 3);
  const to = era + 3;
  const left = levelX(firstOf(from)) - HALF_VIEW - 5;
  const right = levelX(to * 3) + 20;
  return {
    eras: Array.from({ length: to - from + 1 }, (_, i) => from + i),
    levels: Array.from({ length: (to - from + 1) * 3 }, (_, i) => firstOf(from) + i),
    left,
    width: right - left,
  };
}
export type MapWindow = ReturnType<typeof mapWindow>;

// ── Colours: from one to another through the hue (OKLCH), so that halfway
// there is always a colour, never white nor grey ───────────────────────────
type Lch = [number, number, number];
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
export const hexToLch = (hex: string): Lch => {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
};
const lchToHex = ([L, chroma, H]: Lch): string => {
  // (less and less vivid until a screen can show it)
  for (let C = chroma; ; C -= 0.004) {
    const A = C * Math.cos(H);
    const B = C * Math.sin(H);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (C <= 0 || rgb.every((v) => v > -0.002 && v < 1.002))
      return (
        "#" +
        rgb
          .map((v) =>
            Math.round(255 * toGamma(Math.min(1, Math.max(0, v))))
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")
      );
  }
};
/** The middle of the purples */
const PURPLE = (310 * Math.PI) / 180;
export const mixHue = (a: string, b: string, k: number) => {
  const p = hexToLch(a);
  const q = hexToLch(b);
  const turn = 2 * Math.PI;
  // The short way round the wheel, unless it goes through purple
  let d = q[2] - p[2];
  d -= turn * Math.round(d / turn);
  const toPurple = (((PURPLE - p[2]) % turn) + turn) % turn;
  if (d > 0 && toPurple < d) d -= turn;
  else if (d < 0 && toPurple - turn > d) d += turn;
  // (a long way round, dimmer in the middle: at full strength, a rainbow)
  const dip = Math.sin(Math.PI * k) * Math.min(1, Math.abs(d) / Math.PI);
  return lchToHex([
    (p[0] + (q[0] - p[0]) * k) * (1 - 0.38 * dip),
    (p[1] + (q[1] - p[1]) * k) * (1 - 0.45 * dip),
    p[2] + d * k,
  ]);
};

/** The dead of night of the eras after the tenth: the same colour, deeper */
const deepen = (hex: string, light: number) => {
  const [L, C, H] = hexToLch(hex);
  return lchToHex([L * light, C * 0.88, H]);
};
const mapColor = (era: number, layer: SceneLayer) => {
  const color = BIOMES[cycle(era)].map[layer];
  return isDarkEra(era) ? deepen(color, layer < 2 ? 0.72 : 0.6) : color;
};
export const pagePalette = (era: number) => {
  const { colors } = BIOMES[cycle(era)].page;
  return isDarkEra(era) ? colors.map((c) => deepen(c, 0.62)) : colors;
};

/** A layer's colours along the window, [x, colour]: each era its own, and
 *  the whole change in the gap between two */
export function sceneStops(win: MapWindow, layer: SceneLayer): [number, string][] {
  const of = (era: number) => mapColor(era, layer);
  const stops: [number, string][] = [[0, of(win.eras[0])]];
  win.eras.slice(0, -1).forEach((era) => {
    const a = levelX(era * 3) + 2.4 - win.left;
    const b = levelX(firstOf(era + 1)) - 2.4 - win.left;
    for (let i = 0; i <= 8; i++) stops.push([a + ((b - a) * i) / 8, mixHue(of(era), of(era + 1), i / 8)]);
  });
  return stops;
}
export const sceneGradient = (win: MapWindow, layer: SceneLayer) =>
  `linear-gradient(90deg, ${sceneStops(win, layer)
    .map(([x, c]) => `${c} ${x.toFixed(2)}em`)
    .join(", ")})`;

// ── The ridges ────────────────────────────────────────────────────────────
/** Each land is drawn from its levels, so that every one of them stands on a
 *  top (asked for by the user: they were wherever the drawing happened to
 *  be). A top is [x, y]; the levels are 120 apart */
type Top = [number, number];
/** From a level's middle down to what it stands on: a bit less than half a
 *  tile (17.5), whose foot covers the top */
const FOOT = 12;
export const levelTop = (win: MapWindow, level: number): Top => [
  Math.round((levelX(level) - win.left) * 10),
  Math.round(levelY(level) * 10 + FOOT),
];
const topsOf = (win: MapWindow, era: number) => [0, 1, 2].map((i) => levelTop(win, firstOf(era) + i));
/** A piece of drawing around a top: each pair is how far across and how far
 *  down from it («!88», at that height of the map) */
const at = ([x, y]: Top, d: string, { stretch = STRETCH, i }: { stretch?: number; i?: number } = {}) =>
  d.replace(/(-?[\d.]+) (!?)(-?[\d.]+)/g, (_, dx, fixed, dy) => {
    // (a level's piece, no further than its own ground: the next one's
    // begins right after)
    let across = Number(dx);
    if (i !== undefined && i > 0) across = Math.max(-35, across);
    if (i !== undefined && i < 2) across = Math.min(35, across);
    return `${Math.round((x + across * stretch) * 10) / 10} ${Number(dy) + (fixed ? 0 : y)}`;
  });
/** The pieces are drawn 70 wide: wider on the map, and the rest of the
 *  way to the next level is a valley */
const STRETCH = 1.3;
/** What is behind an era is drawn for 210 */
const FAR_STRETCH = 1.7;

/**
 * Each land: what is under its three levels, from halfway to the one before
 * (-35) to halfway to the next (35), and what is behind, far away (from its
 * first level, across the era). No two tops alike (asked for by the user:
 * the same shape three times didn't look natural), and what only repeats in
 * nature repeats: never the outline
 */
interface Land {
  tops: [string, string, string];
  far: string;
}
const LANDS: Land[] = [
  // Hills: a long back, a knoll beside the round one, a slope to the right
  {
    tops: [
      "L-41 !84C-30 !84 -26 1 -6 0C10 -1 12 11 20 13C27 15 27 !89 36 !90",
      "C-31 !91 -30 !77 -24 !77C-19 !77 -20 !82 -17 !79C-13 !72 -11 0 2 0C17 0 16 !88 35 !89",
      "C-29 !89 -27 2 -9 0C9 -2 13 6 22 11C30 15 34 !84 46 !83",
    ],
    far: "C-20 !66 -4 !58 18 !58C44 !58 50 !73 72 !73C92 !73 96 !49 122 !49C146 !49 150 !70 170 !70",
  },
  // A pine wood: an old one, two together, one with a gap in its branches
  {
    tops: [
      "L-34 !91L-24 !88L-12 15L-17 15L-6 6L-10 6L0 -4L9 6L6 6L17 15L12 15L24 !88L27 !90L31 !78L35 !91",
      "L-34 !91L-27 !84L-30 !84L-22 !73L-15 !83L-18 !83L-13 !89L-7 15L-11 15L-4 6L-7 6L1 -4L9 6L6 6L14 15L11 15L20 !90L30 !90",
      "L-35 !91L-30 !76L-24 !90L-21 !90L-13 13L-16 13L-9 5L-1 -4L8 6L6 7L16 14L13 15L25 !90L30 !79L34 !90L40 !90",
    ],
    far: "L-34 !72L-28 !62L-22 !70L-14 !55L-5 !70L6 !64L12 !72L28 !72L36 !57L44 !68L52 !50L62 !70L74 !60L82 !73L98 !73L106 !58L113 !68L121 !47L131 !69L142 !56L150 !71L163 !64L170 !73",
  },
  // Mountains: a wall with its shoulder, a horn, a worn one with two peaks
  {
    tops: [
      "L-40 !90L-27 13L-21 15L-9 -2L1 -4L8 3L15 5L22 17L27 15L35 !91",
      "L-27 !85L-19 17L-15 15L-5 0L2 -5L9 4L13 14L18 17L24 !86L36 !91",
      "L-31 !86L-25 11L-20 9L-15 12L-8 1L3 -3L12 6L17 4L28 17L33 16L45 !88",
    ],
    far: "L-30 !62L-18 !68L4 !50L16 !60L24 !56L42 !74L58 !58L64 !61L84 !36L98 !55L105 !51L124 !70L138 !54L150 !62L170 !74",
  },
  // The sea: a wave that curls, a swell about to break, one falling over
  // with a small one ahead. All of them water and all going the same way (a
  // rock among them, in the sea's colour, was taken for a fake wave)
  {
    tops: [
      "L-46 !88Q-17 -3 5 0Q24 2 25 15Q15 9 17 !85Q22 !91 37 !88",
      "C-26 !88 -17 -1 0 -2C9 -2 11 5 15 13C19 !86 26 !88 36 !86",
      "C-26 !90 -24 -2 -4 -2C12 -3 24 3 25 15C21 8 14 9 14 16C14 !86 20 !89 25 !85C29 !81 33 !80 36 !82C33 !83 34 !88 46 !88",
    ],
    far: "C-16 !74 -8 !63 8 !63C20 !63 24 !72 36 !73C58 !74 66 !57 90 !56C108 !55 112 !70 126 !72C138 !73 144 !67 154 !67C162 !67 166 !74 170 !75",
  },
  // The canyon: a table with its ledges, a slim tower and its needle, steps
  {
    tops: [
      "L-39 !89L-35 13L-28 12L-25 3L-9 3L-7 1L19 1L21 9L30 10L33 !90",
      "L-28 !92L-26 !79L-22 !79L-20 !90L-15 !88L-13 4L-9 0L11 0L14 5L17 !86L30 !90L37 !90",
      "L-27 !90L-24 5L-19 1L15 1L17 8L24 8L26 15L36 16L39 !86L46 !86",
    ],
    far: "L-30 !74L-27 !57L4 !57L7 !65L20 !65L23 !75L47 !75L49 !50L62 !50L64 !75L88 !75L92 !60L99 !60L101 !44L136 !44L139 !62L152 !62L156 !75L170 !75",
  },
  // A city: a block with its steps, a dome, a gabled house; what's between,
  // each its own height
  {
    tops: [
      "L-36 !86L-26 !86L-26 11L-19 11L-19 2L17 2L17 9L23 9L23 !90L28 !90L28 !78L31 !75L34 !78L34 !90",
      "L-31 !90L-31 !82L-23 !82L-23 13L-18 13C-18 -5 18 -5 18 13L24 13L24 !88L33 !88",
      "L-34 !88L-34 !74L-26 !74L-26 !88L-21 !88L-21 12L-2 -4L18 12L18 !84L28 !84L28 !77L38 !77L38 !87L47 !87",
    ],
    far: "L-38 !72L-38 !56L-27 !56L-27 !66L-14 !66L-14 !48L-9 !44L-4 !48L-4 !63L14 !63L14 !70L31 !70L31 !52L46 !52L46 !60L58 !60L58 !71L74 !71L74 !45L79 !45L79 !39L87 !39L87 !45L92 !45L92 !66L108 !66L108 !55L124 !55L124 !69L141 !69L141 !58L154 !58L154 !72L170 !72",
  },
  // Giant mushrooms: a flat one, a tall bell with a small one, one leaning
  {
    tops: [
      "L-7 !90L-4 9Q-20 11 -31 8Q-24 -4 1 -4Q25 -4 30 9Q19 11 6 9L8 !90L24 !90",
      "L-30 !91L-29 !83L-34 !84Q-27 !71 -20 !84L-25 !83L-24 !91L-6 !91L-5 14Q-15 17 -20 13Q-17 -4 0 -4Q17 -4 21 13Q14 17 6 14L7 !90L29 !90",
      "L-9 !91L-2 9Q-14 14 -25 13Q-22 -2 -4 -4Q17 -4 26 7Q18 10 7 8L3 !91L25 !91L26 !83L19 !84Q27 !71 35 !84L30 !83L31 !91",
    ],
    far: "L5 !74L8 !59L-7 !60Q12 !40 33 !60L16 !59L17 !74L60 !74L61 !66L52 !67Q64 !56 76 !67L67 !66L67 !74L101 !74L104 !52L86 !54Q108 !30 131 !54L113 !52L114 !74L148 !74L149 !64L140 !65Q152 !55 163 !65L155 !64L155 !74L170 !74",
  },
  // Ice: a wide table, a sharp one, one leaning on its side
  {
    tops: [
      "L-39 !89L-33 6L-29 4L-12 3L-6 0L15 1L21 4L26 14L31 !89",
      "L-28 !89L-24 !83L-20 18L-16 9L-10 7L-3 -4L4 1L9 0L14 10L20 13L24 !89",
      "L-34 !89L-31 !84L-27 !84L-24 !89L-21 !88L-13 2L-7 -2L5 0L18 9L30 14L38 !88",
    ],
    far: "L-34 !75L-26 !60L-12 !57L-4 !63L4 !75L34 !75L44 !52L51 !55L58 !45L70 !63L79 !75L104 !75L108 !62L139 !55L146 !66L150 !75L170 !75",
  },
  // Volcanoes: a wide open one, a low one with a second mouth, a steep one
  // that lost a side
  {
    tops: [
      "L-46 !87Q-27 !84 -21 1L-15 4L-11 7L9 7L16 3L19 0Q25 !82 37 !89",
      "Q-30 !87 -25 !81L-20 !82L-16 1L-9 5L11 6L17 2Q21 12 25 14L31 15Q32 !88 35 !90",
      "L-25 !86Q-19 !80 -15 -1L-8 6L6 7L13 5L17 12L23 14Q29 !87 46 !87",
    ],
    far: "Q-14 !73 0 !52L5 !54L13 !53L17 !51Q28 !73 52 !74Q72 !72 86 !41L92 !45L103 !45L109 !42Q121 !72 142 !74L170 !75",
  },
  // The moon: a round height, one worn by its craters, a broken rim
  {
    tops: [
      "L-42 !80C-30 !80 -26 0 0 0C20 0 21 13 27 !80L30 !77Q36 !91 43 !79",
      "L-26 !82C-20 !82 -21 3 -13 0Q0 5 13 0C19 3 17 14 22 15L25 13Q30 !90 35 !83",
      "L-33 !86L-30 !81Q-25 !90 -20 !80C-16 4 -14 0 -8 -1L6 1C15 2 16 9 23 13L29 14C33 !86 38 !85 46 !80",
    ],
    far: "C-22 !66 -10 !56 8 !56C24 !56 26 !66 34 !68L39 !65Q51 !77 63 !64L68 !67C80 !66 82 !44 104 !44C126 !44 128 !64 138 !67L143 !64Q150 !73 157 !66L170 !72",
  },
];
/** Which of the three is under a level: the second time round (at night), in
 *  another order */
const shapeOf = (era: number, i: number) => (isDarkEra(era) ? (i + 1) % 3 : i);

/** The ground of the whole window, one line (its fill has the colours) */
export function ridgePath(win: MapWindow) {
  const lands = win.eras.map((era) => {
    const tops = topsOf(win, era);
    const { tops: shapes } = LANDS[cycle(era)];
    // (a low mound from an era to the next, never a step: its sign stands there)
    const a = tops[0][0];
    const b = tops[2][0];
    return `L${a - 105} 76C${a - 84} 76 ${a - 78} 88 ${a - 62} 88${tops.map((top, i) => at(top, shapes[shapeOf(era, i)], { i })).join("")}C${b + 78} 87 ${b + 84} 76 ${b + 105} 76`;
  });
  return `M-20 130V76${roll(-20, topsOf(win, win.eras[0])[0][0] - 107, 78, 9)}${lands.join("")}L${Math.round(win.width * 10) + 20} 76V130Z`;
}

/** Open ground up to the first era: long low waves, none like the last */
function roll(from: number, to: number, y: number, tall: number) {
  let d = "";
  let up = true;
  for (let x = from, i = 3; to - x > 30; i++, up = !up) {
    const w = Math.min(to - x, 58 + ((i * 41) % 47));
    const h = tall * (0.5 + ((i * 23) % 11) / 11) * (up ? -2 : 1);
    d += `Q${Math.round(x + w * 0.45)} ${(y + h).toFixed(1)} ${x + w} ${y + ((i * 7) % 5) - 2}`;
    x += w;
  }
  return d;
}

/** Far away, behind it: another line, in the ridge's colours, faint */
export function farPath(win: MapWindow) {
  const lands = win.eras.map((era) => {
    const first = topsOf(win, era)[0];
    return at(first, `L-50 !72${LANDS[cycle(era)].far}`, { stretch: FAR_STRETCH });
  });
  return `M-20 130V72${roll(-20, topsOf(win, win.eras[0])[0][0] - 90, 68, 15)}${lands.join("")}L${Math.round(win.width * 10) + 20} 72V130Z`;
}

/** In front, at the foot: soft ground, never the same twice in a row */
export function nearPath(win: MapWindow) {
  const end = Math.round(win.width * 10) + 20;
  let d = "M-20 130V92";
  let x = -20;
  for (let i = win.eras[0] * 7; x < end; i++) {
    const w = 46 + ((i * 37) % 53);
    const y = 90 + ((i * 29) % 7);
    d += `Q${x + w / 2} ${2 * y - 94} ${x + w} ${91 + ((i * 17) % 4)}`;
    x += w;
  }
  return `${d}V130Z`;
}

/** What some lands have on their tops: foam, a touch of snow, the craters' glow */
const MARKS: Record<number, { kind: "snow" | "crater"; tops: [string, string, string] }> = {
  3: {
    kind: "snow",
    tops: [
      "M-14 7Q-4 0 6 2Q20 3 24 13Q15 6 5 7Q-5 5 -14 7Z",
      "M-13 6C-8 0 -4 0 0 0C7 0 9 6 14 14C7 10 5 5 -1 5C-6 4 -9 4 -13 6Z",
      "M-17 8C-12 0 -8 0 -4 0C10 -1 22 4 24 13C19 5 9 5 1 5C-6 4 -12 4 -17 8Z",
    ],
  },
  7: {
    kind: "snow",
    tops: [
      "M-33 6L-29 4L-12 3L-6 0L15 1L21 4L24 10L17 8L12 13L3 8L-6 14L-13 9L-22 13L-28 10L-34 12Z",
      "M-16 9L-10 7L-3 -4L4 1L9 0L14 10L9 9L6 17L1 10L-5 16L-9 12L-14 17L-18 14Z",
      "M-13 2L-7 -2L5 0L18 9L30 14L20 15L13 12L8 17L0 9L-7 14L-10 9L-16 10Z",
    ],
  },
  8: {
    kind: "crater",
    tops: ["M-20 2L-15 5L-11 8L9 8L16 4L19 1", "M-16 2L-9 6L11 7L17 3", "M-15 0L-8 7L6 8L13 6L17 12"],
  },
};
export const landMarks = (win: MapWindow) =>
  win.eras.flatMap((era) => {
    const mark = MARKS[cycle(era)];
    return mark
      ? [{ kind: mark.kind, d: topsOf(win, era).map((top, i) => at(top, mark.tops[shapeOf(era, i)])).join("") }]
      : [];
  });

/** The way to a level, for the walk to it (LevelCrossing): the map's own
 *  ground, from the level before, seen up close. `from` and `to`: where the
 *  view starts and ends, in % of the drawing. `ahead`: levels seen after it */
export function levelWay(level: number, ahead = 1) {
  const win = mapWindow(level);
  const [a] = levelTop(win, level - 1);
  const [b] = levelTop(win, level);
  const left = a - 280;
  const width = b - a + 560;
  const line = (levels: number[]) =>
    levels.map((l) => `${levelTop(win, l)[0]},${levelY(l) * 10}`).join(" ");
  const near = Array.from({ length: 3 + ahead }, (_, i) => level - 2 + i).filter((l) => l > 0);
  const at = (x: number) => Math.round(((x - left) / width) * 10000) / 100;
  return {
    viewBox: `${left} 40 ${width} 60`,
    ratio: width / 60,
    /** The levels around: where they stand, in ems of the drawing (10 units) */
    tiles: near.map((l) => ({ level: l, x: (levelTop(win, l)[0] - left) / 10, y: levelY(l) - 4 })),
    /** The dots through them, the way walked before and the new stretch */
    dots: line(near),
    walked: line(near.filter((l) => l < level)),
    walk: line([level - 1, level]),
    from: at(a),
    to: at(b),
    far: farPath(win),
    ridge: ridgePath(win),
    near: nearPath(win),
    marks: landMarks(win),
    /** [x, colour] of the ridge and of what is in front */
    stops: ([2, 3] as SceneLayer[]).map((layer) => sceneStops(win, layer).map(([x, c]) => [x * 10, c] as const)),
    end: win.width * 10,
  };
}

/** The dots from a level to the next */
export const wayPoints = (win: MapWindow) =>
  [...win.levels, win.levels[win.levels.length - 1] + 1]
    .map((l) => `${((levelX(l) - win.left) * 10).toFixed(1)},${levelY(l) * 10}`)
    .join(" ");

/** The way already walked, between two levels */
export const walkedPoints = (win: MapWindow, from: number, to: number) =>
  win.levels
    .filter((l) => l >= from && l <= to)
    .map((l) => `${((levelX(l) - win.left) * 10).toFixed(1)},${levelY(l) * 10}`)
    .join(" ");

/** The threshold's vortex: its arms, from the hole to the rim (100 × 100) */
export const vortexArms = (arms = 6, inner = 26, outer = 50) =>
  Array.from({ length: arms }, (_, i) => {
    const line = (offset: (k: number) => number) =>
      Array.from({ length: 9 }, (_, s) => {
        const k = s / 8;
        const r = inner + (outer - inner) * k;
        const a = ((i * 360) / arms + 80 * k) * (Math.PI / 180) + offset(k);
        return `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
      });
    return `M${[...line(() => 0), ...line((k) => 0.2 + 0.45 * k).reverse()].join("L")}Z`;
  }).join("");

