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
const LEVEL_GAP = 7;
/** From an era to the next, more than from a level to the next */
const ERA_GAP = 5;
export const levelX = (level: number) => level * LEVEL_GAP + (eraOf(level) - 1) * ERA_GAP;
const HEIGHTS = [5.6, 6.4, 5.5, 6.3, 5.4, 6.2];
export const levelY = (level: number) => HEIGHTS[level % HEIGHTS.length];
/** The first level of an era, and where its sign stands */
const firstOf = (era: number) => era * 3 - 2;
export const signX = (era: number) => levelX(firstOf(era)) - (era > 1 ? 5.6 : 4.6);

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
type Draw = (x: number) => string;
const at = (x: number, points: [number, number][]) => points.map(([px, y]) => `L${x + px} ${y}`).join("");
const curve = (x: number, points: [number, number, number, number][]) =>
  points.map(([cx, cy, px, y]) => `Q${x + cx} ${cy} ${x + px} ${y}`).join("");
/** One era, 210 wide: hills, pines, mountains, waves, dunes, a city */
const LANDS: Draw[] = [
  (x) => curve(x, [[26, 56, 52, 72], [78, 88, 105, 70], [132, 52, 158, 72], [184, 90, 210, 74]]),
  (x) =>
    [8, 30, 50, 78, 104, 128, 150, 178]
      .map((px, i) => at(x, [[px, 80], [px + 11, [56, 64, 50, 60, 52, 66, 54, 62][i]], [px + 22, 80]]))
      .join(""),
  (x) => at(x, [[24, 52], [40, 66], [66, 40], [92, 70], [112, 54], [138, 74], [164, 44], [190, 70], [210, 74]]),
  (x) =>
    Array.from({ length: 7 }, (_, i) =>
      curve(x, [[i * 30 + 9, 60, i * 30 + 18, 66], [i * 30 + 15, 74, i * 30 + 30, 74]]),
    ).join(""),
  (x) => curve(x, [[50, 44, 92, 72], [132, 52, 170, 66], [200, 76, 210, 74]]),
  (x) => {
    const roofs: [number, number][] = [[8, 58], [26, 70], [34, 46], [50, 62], [64, 52], [72, 44], [80, 52], [88, 72], [100, 56], [118, 66], [128, 42], [146, 60], [156, 70], [168, 54], [186, 66], [198, 74]];
    let y = 74;
    return roofs.map(([px, to]) => {
      const step = at(x, [[px, y], [px, to]]);
      y = to;
      return step;
    }).join("");
  },
  // (mushrooms: the stem, the cap over it, down again)
  (x) =>
    [[22, 56, 11], [56, 64, 8], [92, 50, 14], [132, 62, 9], [168, 54, 12]]
      .map(
        ([px, top, cap]) =>
          `${at(x, [[px - 2, 76], [px - 2, top], [px - cap, top]])}Q${x + px} ${top - cap * 1.9} ${x + px + cap} ${top}${at(x, [[px + 2, top], [px + 2, 76]])}`,
      )
      .join(""),
  // (ice: two bergs, their peaks between the levels)
  (x) => at(x, [[14, 76], [30, 62], [46, 60], [54, 44], [64, 34], [73, 42], [79, 56], [90, 62], [100, 76], [118, 76], [126, 60], [134, 50], [141, 44], [149, 54], [154, 64], [164, 68], [172, 76], [186, 70], [198, 72]]),
  // (volcanoes: their craters open)
  (x) => curve(x, [[46, 72, 62, 38]]) + at(x, [[70, 42], [78, 38]]) + curve(x, [[92, 70, 108, 75], [126, 70, 134, 50]]) + at(x, [[141, 53], [148, 50]]) + curve(x, [[158, 72, 172, 76], [190, 70, 210, 76]]),
  // (the moon: craters, their rims up)
  (x) => at(x, [[10, 66], [18, 60]]) + curve(x, [[38, 80, 58, 60]]) + at(x, [[66, 66], [84, 67], [90, 62]]) + curve(x, [[102, 74, 114, 62]]) + at(x, [[120, 67], [138, 64], [146, 57]]) + curve(x, [[168, 82, 190, 57]]) + at(x, [[198, 65]]),
];
/** The ground of the whole window, one line (its fill has the colours) */
export function ridgePath(win: MapWindow) {
  const lands = win.eras.map((era) => {
    const x = Math.round((levelX(firstOf(era)) - 3.5 - win.left) * 10);
    return `L${x - 14} 76${LANDS[cycle(era)](x)}L${x + 226} 76`;
  });
  return `M-20 130V76${lands.join("")}L${Math.round(win.width * 10) + 20} 76V130Z`;
}

/** What some lands have on their ridge: a touch of snow, the craters' glow */
const poly = (x: number, points: [number, number][]) => `M${points.map(([px, y]) => `${x + px} ${y}`).join("L")}Z`;
const MARKS: Record<number, (x: number) => { kind: "snow" | "crater"; d: string }[]> = {
  7: (x) => [
    { kind: "snow", d: poly(x, [[54, 44], [64, 34], [73, 42], [76, 49], [71, 46], [66, 53], [60, 46], [52, 49]]) + poly(x, [[134, 50], [141, 44], [149, 54], [151, 58], [145, 54], [140, 59], [135, 53], [132, 53]]) },
  ],
  8: (x) => [{ kind: "crater", d: `M${x + 63} 39L${x + 70} 42L${x + 77} 39M${x + 135} 51L${x + 141} 53L${x + 147} 51` }],
};
export const landMarks = (win: MapWindow) =>
  win.eras.flatMap((era) => MARKS[cycle(era)]?.(Math.round((levelX(firstOf(era)) - 3.5 - win.left) * 10)) ?? []);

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

