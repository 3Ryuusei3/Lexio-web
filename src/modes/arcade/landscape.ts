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
const HEIGHTS = [5.4, 5.8, 5.3, 5.7, 5.2, 5.6];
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
/** Each land is drawn from its levels, so that every one of them stands on a
 *  top (asked for by the user: they were wherever the drawing happened to
 *  be). A top is [x, y]; the levels are 70 apart, an era is 210 wide */
type Top = [number, number];
type Draw = (tops: Top[]) => string;
type Points = [number, number][];
/** From a level's middle down to what it stands on: a bit less than half a
 *  tile (17.5), whose foot covers the top */
const FOOT = 12;
/** The foot of every land, between its tops */
const LOW = 88;
export const levelTop = (win: MapWindow, level: number): Top => [
  Math.round((levelX(level) - win.left) * 10),
  Math.round(levelY(level) * 10 + FOOT),
];
const topsOf = (win: MapWindow, era: number) => [0, 1, 2].map((i) => levelTop(win, firstOf(era) + i));
/** Points around a top: [across, down from it] */
const near = ([x, top]: Top, points: Points) => points.map(([dx, dy]) => `L${x + dx} ${top + dy}`).join("");
/** …down to the foot */
const foot = ([x]: Top, dx: number, y = LOW) => `L${x + dx} ${y}`;
const each = (land: (top: Top, i: number) => string): Draw => (tops) => tops.map(land).join("");

/** Hills, pines, mountains, waves, mesas, a city… */
const LANDS: Draw[] = [
  // Hills: round
  each(
    ([x, y]) =>
      `L${x - 35} ${LOW}C${x - 18} ${LOW} ${x - 19} ${y} ${x} ${y}C${x + 19} ${y} ${x + 18} ${LOW} ${x + 35} ${LOW}`,
  ),
  // Pines: a big one under each level, a small one in between
  each((t) => foot(t, -25) + near(t, [[0, -4]]) + foot(t, 25) + foot(t, 27) + foot(t, 35, 73) + foot(t, 43)),
  // Mountains: with their shoulders
  each((t, i) => {
    const m = i % 2 ? -1 : 1;
    const side: Points = [[-22 * m, 13], [-15 * m, 11], [0, -3], [14 * m, 8], [21 * m, 9]];
    return foot(t, -34) + near(t, m > 0 ? side : [...side].reverse()) + foot(t, 34);
  }),
  // Waves: they rise slowly and curl over
  each(
    ([x, y]) =>
      `L${x - 38} ${LOW}Q${x - 14} ${y - 2} ${x + 6} ${y}Q${x + 25} ${y + 1} ${x + 27} ${y + 13}Q${x + 14} ${y + 9} ${x + 18} ${LOW - 2}Q${x + 24} ${LOW + 1} ${x + 32} ${LOW}`,
  ),
  // The canyon: flat tops, a ledge at one side
  each((t, i) => {
    const m = i % 2 ? -1 : 1;
    const side: Points = [[-26 * m, 12], [-22 * m, 5], [21 * m, 5], [23 * m, 11], [29 * m, 13]];
    return foot(t, -31) + near(t, m > 0 ? side : [...side].reverse()) + foot(t, 32);
  }),
  // A city: a roof under each level, lower ones in between
  each((t, i) => foot(t, -21) + near(t, [[-21, 5], [21, 5]]) + foot(t, 21, 82) + foot(t, 28, 82) + foot(t, 28, i % 2 ? 72 : 76) + foot(t, 38, i % 2 ? 72 : 76) + foot(t, 38, 80) + foot(t, 49, 80)),
  // Giant mushrooms: the stem, the cap over it; a small one in between
  each((t) => {
    const [x, y] = t;
    return `${foot(t, -5)}${near(t, [[-5, 11], [-26, 11]])}Q${x} ${y - 9} ${x + 26} ${y + 11}${near(t, [[5, 11]])}${foot(t, 5)}${foot(t, 33)}${foot(t, 33, 79)}${foot(t, 27, 79)}Q${x + 35} 70 ${x + 43} 79${foot(t, 37, 79)}${foot(t, 37)}`;
  }),
  // Ice: a berg under each level, still water in between
  each((t) => foot(t, -30) + near(t, [[-24, 14], [-14, 9], [-7, 0], [3, -3], [13, 6], [22, 12]]) + foot(t, 29)),
  // Volcanoes: their craters open
  each(
    ([x, y]) =>
      `L${x - 35} ${LOW}Q${x - 24} ${LOW - 3} ${x - 20} ${y + 2}L${x - 11} ${y + 7}L${x + 11} ${y + 7}L${x + 20} ${y + 2}Q${x + 24} ${LOW - 3} ${x + 35} ${LOW}`,
  ),
  // The moon: round heights, a crater with its rims up in between
  each(
    ([x, y]) =>
      `L${x - 25} 83C${x - 14} 83 ${x - 17} ${y} ${x} ${y}C${x + 17} ${y} ${x + 14} 83 ${x + 25} 83L${x + 28} 76Q${x + 35} 90 ${x + 42} 76L${x + 45} 83`,
  ),
];
/** The ground of the whole window, one line (its fill has the colours) */
export function ridgePath(win: MapWindow) {
  const lands = win.eras.map((era) => {
    const tops = topsOf(win, era);
    // (level ground from an era to the next: its sign stands there)
    return `L${tops[0][0] - 49} 76${LANDS[cycle(era)](tops)}L${tops[2][0] + 51} 76`;
  });
  return `M-20 130V76${lands.join("")}L${Math.round(win.width * 10) + 20} 76V130Z`;
}

/** What some lands have on their tops: a touch of snow, the craters' glow */
const poly = ([x, y]: Top, points: Points) => `M${points.map(([dx, dy]) => `${x + dx} ${y + dy}`).join("L")}Z`;
const MARKS: Record<number, { kind: "snow" | "crater"; draw: (top: Top) => string }> = {
  7: {
    kind: "snow",
    draw: (t) => poly(t, [[-24, 14], [-14, 9], [-7, 0], [3, -3], [13, 6], [22, 12], [17, 17], [11, 12], [4, 20], [-4, 13], [-12, 19], [-17, 14]]),
  },
  8: { kind: "crater", draw: ([x, y]) => `M${x - 19} ${y + 3}L${x - 11} ${y + 8}L${x + 11} ${y + 8}L${x + 19} ${y + 3}` },
};
export const landMarks = (win: MapWindow) =>
  win.eras.flatMap((era) => {
    const mark = MARKS[cycle(era)];
    return mark ? [{ kind: mark.kind, d: topsOf(win, era).map(mark.draw).join("") }] : [];
  });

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

