/**
 * The illustration behind each mode (atoms/PageScene), chosen by the user in
 * December 2026 instead of the drifting dots: always still. Atmosphere, not
 * decoration (asked for by the user: they were distracting): a soft sky, one
 * light, two or three grounds with tones close to each other and mist
 * between them. No letters, numbers, small shapes nor bright spots.
 * INFINITO's change with the era: ten lands (modes/arcade/landscape, the
 * same ones as its map).
 */
import { biomeOf, isDarkEra, mixHex, pagePalette } from "../modes/arcade/landscape";
import {
  blankTile,
  circle,
  city,
  craters,
  glow,
  hills,
  iceberg,
  isSmall,
  mist,
  mushrooms,
  peaks,
  pines,
  rect,
  seeded,
  sky,
  stars,
  volcano,
  waves,
} from "./draw";

import { BABEL_SKIES } from "./babelSkies";
import type { BossId } from "../modes/babel/bosses";

export type SceneId = "home" | "classic" | "babel" | `babel-${BossId}` | "sprint" | "daily" | "fiesta" | `era-${number}`;

interface Scene {
  /** The page's colour above and below (the status bar; what the page shows
   *  beyond the drawing; the fade under the phones' buttons) */
  top: string;
  bottom: string;
  /** The SVG's inside, for a window of this size */
  draw: (w: number, h: number, id: string) => string;
}

const home: Scene = {
  top: "#24045a",
  bottom: "#4a1a94",
  // Big blank tiles, almost out of sight (chosen by the user: no letters)
  draw: (w, h, id) => {
    const small = isSmall(w);
    // [their middle, size, turn, opacity] (phones: none on the top edge, the
    // status bar would cut it)
    const tiles: [number, number, number, number, number][] = small
      ? // (what's in sight: from under the box to the menu, so stronger)
        [[0.1, 0.87, 170, -14, 0.36], [0.56, 0.95, 200, 10, 0.26], [0.98, 0.83, 150, 18, 0.38]]
      : [[0.01, 0.3, 300, -14, 0.09], [0.03, 0.86, 380, 10, 0.1], [0.99, 0.2, 340, 16, 0.09], [0.985, 0.78, 320, -10, 0.1], [0.38, 1.04, 300, 14, 0.08], [0.66, 0, 280, -12, 0.07]];
    return (
      sky(id, w, h, ["#24045a", "#3d1488", "#4a1a94"]) +
      glow(`${id}-g`, w * 0.5, h * 0.9, w * 0.75, h * 0.5, "#9a5ae0", small ? 0.42 : 0.26) +
      tiles.map(([x, y, size, turn, opacity]) => blankTile(w * x, h * y, size, turn, "#a070f0", opacity)).join("")
    );
  },
};

/** BABEL's own tower (atoms/BabelTower), only its outline: ten floors, each a
 *  bit narrower, the boss's one higher, and the crown. Its middle, its foot,
 *  its width, a floor's height */
const tower = (x: number, foot: number, wide: number, high: number, fill: string) => {
  let out = "";
  for (let i = 0; i < 10; i++) {
    const w = wide * (1 - i * 0.05);
    const each = high * (i === 9 ? 1.45 : 1);
    out += rect(x - w / 2, foot - high * i - each, w, each + 1, fill);
  }
  const y = foot - high * 10.45;
  const c = wide * 0.17;
  const crown = `M${(x - c).toFixed(1)} ${(y + 1).toFixed(1)}l${(-c * 0.22).toFixed(1)} ${(-c * 1.25).toFixed(1)}l${(c * 0.62).toFixed(1)} ${(c * 0.5).toFixed(1)}L${x.toFixed(1)} ${(y - c * 1.6).toFixed(1)}l${(c * 0.6).toFixed(1)} ${(c * 0.85).toFixed(1)}l${(c * 0.62).toFixed(1)} ${(-c * 0.5).toFixed(1)}l${(-c * 0.22).toFixed(1)} ${(c * 1.25).toFixed(1)}Z`;
  return `${out}<path d="${crown}" fill="${fill}"/>`;
};
const DUSK = { sky: ["#2a0f45", "#5a2350", "#8a4038"], tower: "#54243f", haze: "#7a3a3e", ground: "#33142f" };
const babelScene = (boss?: BossId): Scene => {
  const own = boss ? BABEL_SKIES[boss] : null;
  const c = own?.page ?? DUSK;
  return {
  top: c.sky[0],
  bottom: c.ground,
  // The tower you climb, far away in the haze at sunset
  draw: (w, h, id) => {
    const small = isSmall(w);
    const y = h * 0.96;
    // What the box leaves at each side (its width goes with the window's
    // height), and the towers' size
    const side = Math.max(w * 0.05, (w - h * 1.44) / 2);
    const k = Math.min(1.5, Math.max(1, side / 90));
    return (
      sky(id, w, h, c.sky) +
      glow(`${id}-g`, w * 0.5, h * 0.95, w * 0.8, h * 0.5, own?.light ?? "#e07a3c", own ? 0.16 : 0.3) +
      // (its boss's own shape: on phones, where the box leaves it in sight)
      (own
        ? own.art(
            small
              ? { id, w, h, x: w * 0.2, y: h * 0.72, r: h * 0.045, soft: 0.8 }
              : { id, w, h, x: w - side * 0.45, y: h * 0.2, r: Math.min(110, Math.max(64, side * 0.75)), soft: 0.8 },
            own.light,
          )
        : "") +
      // (phones: whole, under the box; wide: half of one at each side)
      (small
        ? tower(w * 0.68, h * 0.95, 136, h * 0.024, c.tower)
        : tower(side * 0.14, y, 176 * k, h * 0.066, c.tower) + tower(w - side * 0.1, h * 1.2, 190 * k, h * 0.066, c.tower)) +
      mist(`${id}-n`, w, h * (small ? 0.76 : 0.5), y, c.haze, 0.5) +
      hills({ w, h, y, fill: c.ground }, h * 0.05, small ? 300 : 620)
    );
  },};
};
const babel = babelScene();

const sprint: Scene = {
  top: "#081244",
  bottom: "#0d3a6e",
  // The running track, straight to the light at the end
  draw: (w, h, id) => {
    const small = isSmall(w);
    const far = h * (small ? 0.62 : 0.5);
    const lanes = 8;
    const near = small ? w * 2.6 : w * 1.5;
    const away = small ? w * 0.7 : w * 0.34;
    const at = (i: number, wide: number) => (w / 2 - wide / 2 + (wide / lanes) * i).toFixed(1);
    let out =
      sky(id, w, h, ["#081244", "#0f3a78", "#0f3a78"]) +
      // (phones: none, the box leaves one alone in sight, like a speck)
      stars(w, h * 0.35, small ? 0 : 24) +
      glow(`${id}-g`, w / 2, far, w * 0.7, h * 0.34, "#2fb6d8", 0.3) +
      rect(0, far, w, h - far, "#0c2f60");
    for (let i = 0; i < lanes; i++)
      out += `<path d="M${at(i, away)} ${far}L${at(i, near)} ${h}H${at(i + 1, near)}L${at(i + 1, away)} ${far}Z" fill="${i % 2 ? "#0f3d74" : "#0d386c"}"/>`;
    for (let i = 0; i <= lanes; i++)
      out += `<path d="M${at(i, away)} ${far}L${at(i, near)} ${h}" stroke="#8fe6ee" stroke-opacity=".11" stroke-width="${small ? 2 : 3}"/>`;
    return out + glow(`${id}-n`, w / 2, far, w * 0.5, h * 0.12, "#2fb6d8", 0.26);
  },
};

const daily: Scene = {
  top: "#17205a",
  bottom: "#0a3a30",
  // First light, over the hills
  draw: (w, h, id) => {
    const small = isSmall(w);
    const y = h * (small ? 0.79 : 0.7);
    return (
      sky(id, w, h, ["#17205a", "#1a5660", "#3a8060"]) +
      glow(`${id}-g`, w * 0.5, y, w * 0.8, h * 0.45, "#e8cf6a", 0.36) +
      hills({ w, h, y: y + h * 0.02, fill: "#1f6654" }, h * 0.07, small ? 330 : 700) +
      mist(`${id}-m`, w, y - h * 0.04, y + h * 0.14, "#4a8a62", 0.35) +
      hills({ w, h, y: y + h * 0.1, fill: "#145244" }, h * 0.08, small ? 390 : 860, -190) +
      mist(`${id}-n`, w, y + h * 0.04, y + h * 0.24, "#2a6e56", 0.3) +
      hills({ w, h, y: y + h * 0.2, fill: "#0a3a30" }, h * 0.06, small ? 300 : 640, -80)
    );
  },
};

/** Half a stage curtain, from the window's edge (`dir` 1: the left one): its
 *  folds, tied back at `tie` and opening again below. `wide`: at the top */
const curtain = (x: number, dir: 1 | -1, wide: number, tie: number, h: number, fills: string[]) => {
  const folds = 5;
  let out = "";
  // (from the inner fold out, each one over the one before)
  for (let i = folds; i > 0; i--) {
    const at = (part: number) => (x + dir * ((wide * part * i) / folds)).toFixed(1);
    out += `<path d="M${x} 0H${at(1)}C${at(1)} ${(tie * 0.55).toFixed(1)} ${at(0.5)} ${(tie * 0.8).toFixed(1)} ${at(0.5)} ${tie.toFixed(1)}C${at(0.52)} ${(tie + (h - tie) * 0.45).toFixed(1)} ${at(0.72)} ${(tie + (h - tie) * 0.6).toFixed(1)} ${at(0.74)} ${h}H${x}Z" fill="${fills[i % fills.length]}"/>`;
  }
  return out;
};
const fiesta: Scene = {
  top: "#8a1b55",
  bottom: "#230640",
  // A theatre with its curtain drawn back (chosen by the user among four
  // ideas; the confetti falls when somebody wins, not all the time)
  draw: (w, h, id) => {
    const small = isSmall(w);
    // (at least what the box leaves at each side)
    const wide = small ? w * 0.36 : Math.max(w * 0.13, (w - h * 1.3) / 2);
    const floor = h * (small ? 0.93 : 0.955);
    const each = small ? w / 6 : w / 12;
    const rail = small ? 26 : 22;
    let valance = "";
    for (let i = 0; i * each < w - 1; i++)
      valance += `<path d="M${(i * each).toFixed(1)} 0h${each.toFixed(1)}v${rail}a${(each / 2).toFixed(1)} ${(each * 0.32).toFixed(1)} 0 0 1 ${(-each).toFixed(1)} 0z" fill="${i % 2 ? "#a3265f" : "#8a1b55"}"/>`;
    return (
      sky(id, w, h, ["#2b0a4c", "#4d1360", "#6b1c66"]) +
      glow(`${id}-g`, w * 0.5, floor, w * 0.62, h * 0.55, "#f85091", 0.26) +
      rect(0, floor, w, h - floor, "#230640") +
      curtain(0, 1, wide, h * 0.62, h, ["#7d184f", "#93205a"]) +
      curtain(w, -1, wide, h * 0.62, h, ["#7d184f", "#93205a"]) +
      valance +
      rect(0, 0, w, small ? 4 : 5, "#8a1b55")
    );
  },
};

const classic: Scene = {
  top: "#331a30",
  bottom: "#3c2028",
  // The old game: a library with a lamp on
  draw: (w, h, id) => {
    const small = isSmall(w);
    const r = seeded(21);
    const rows = small ? 5 : 4;
    const each = h / rows;
    let out = "";
    for (let row = 1; row <= rows; row++) {
      const y = each * row - 10;
      for (let x = -10; x < w; ) {
        const wide = (small ? 24 : 40) + r() * (small ? 18 : 34);
        const high = each * (0.6 + r() * 0.16);
        if (r() < 0.88) out += rect(x, y - high, wide - 3, high, r() > 0.5 ? "#a86a48" : "#8a5444", 1, 3);
        x += wide;
      }
      out += rect(0, y, w, small ? 8 : 12, "#1e0e18");
    }
    return (
      sky(id, w, h, ["#331a30", "#4a2a2c"]) +
      `<g opacity=".17">${out}</g>` +
      glow(`${id}-g`, w * 0.5, h * (small ? 0.8 : 0.5), w * 0.8, h * 0.55, "#e08a4a", 0.2)
    );
  },
};

/** INFINITO: the era's land, its grounds one behind the other */
interface Land {
  w: number;
  h: number;
  /** The horizon */
  y: number;
  /** Its grounds' colours, far to near */
  c: string[];
  /** The height of what stands on them (phones: less, to be seen whole) */
  tall: number;
  small: boolean;
  /** The mist over a ground, before the next one */
  haze: (from: number) => string;
  /** A soft light of the land's colour */
  light: (x: number, y: number, rx: number, ry: number, opacity: number) => string;
}
const LANDS: ((land: Land) => string)[] = [
  // 1. Hills
  ({ w, h, y, c, small, haze }) =>
    hills({ w, h, y, fill: c[0] }, h * 0.1, small ? 330 : 700) +
    haze(y - h * 0.04) +
    hills({ w, h, y: y + h * 0.1, fill: c[1] }, h * 0.1, small ? 390 : 860, -190) +
    haze(y + h * 0.06) +
    hills({ w, h, y: y + h * 0.21, fill: c[2] }, h * 0.07, small ? 300 : 640, -80),
  // 2. A pine wood
  ({ w, h, y, c, small, haze }) =>
    pines({ w, h, y: y + h * 0.02, fill: c[0] }, h * 0.17, small ? 60 : 110, 5) +
    haze(y - h * 0.06) +
    pines({ w, h, y: y + h * 0.13, fill: c[1] }, h * 0.2, small ? 84 : 150, 9) +
    haze(y + h * 0.04) +
    hills({ w, h, y: y + h * 0.24, fill: c[2] }, h * 0.06, small ? 360 : 760, -100),
  // 3. Mountains
  ({ w, h, y, c, tall, small, haze }) =>
    peaks({ w, h, y, fill: c[0] }, small ? 360 : 760, [[0, 0], [0.24, tall * 0.17], [0.38, tall * 0.09], [0.6, tall * 0.25], [0.86, tall * 0.05]]) +
    haze(y - h * 0.12) +
    peaks({ w, h, y: y + h * 0.12, fill: c[1] }, small ? 330 : 700, [[0, 0], [0.34, tall * 0.18], [0.58, tall * 0.05], [0.78, tall * 0.12]]) +
    haze(y + h * 0.04) +
    peaks({ w, h, y: y + h * 0.24, fill: c[2] }, small ? 420 : 900, [[0, 0], [0.3, tall * 0.09], [0.56, tall * 0.01], [0.8, tall * 0.11]]),
  // 4. The sea
  ({ w, h, y, c, small, haze }) =>
    waves({ w, h, y: y + h * 0.03, fill: c[0] }, h * 0.03, small ? 150 : 280) +
    haze(y) +
    waves({ w, h, y: y + h * 0.12, fill: c[1] }, h * 0.04, small ? 200 : 380, -60) +
    haze(y + h * 0.08) +
    waves({ w, h, y: y + h * 0.23, fill: c[2] }, h * 0.05, small ? 260 : 500, -140),
  // 5. The canyon: flat tops
  ({ w, h, y, c, tall, small, haze }) => {
    const mesa = (a: number, b: number): [number, number][] => [[0, 0], [0.08, a], [0.34, a], [0.4, b * 0.5], [0.52, b * 0.5], [0.58, b], [0.8, b], [0.9, 0]];
    return (
      peaks({ w, h, y, fill: c[0] }, small ? 340 : 700, mesa(tall * 0.15, tall * 0.24)) +
      haze(y - h * 0.12) +
      peaks({ w, h, y: y + h * 0.13, fill: c[1] }, small ? 420 : 900, mesa(tall * 0.18, tall * 0.09)) +
      haze(y + h * 0.03) +
      hills({ w, h, y: y + h * 0.25, fill: c[2] }, h * 0.07, small ? 360 : 760, -100)
    );
  },
  // 6. A city
  ({ w, h, y, c, tall, small, haze }) =>
    city({ w, h, y: y + h * 0.03, fill: c[0] }, tall * 0.26, small ? 66 : 120, 4) +
    haze(y - h * 0.12) +
    city({ w, h, y: y + h * 0.15, fill: c[1] }, tall * 0.24, small ? 84 : 160, 8) +
    haze(y + h * 0.04) +
    city({ w, h, y: y + h * 0.27, fill: c[2] }, tall * 0.12, small ? 110 : 210, 2),
  // 7. Giant mushrooms
  ({ w, h, y, c, small, haze }) =>
    mushrooms({ w, h, y: y + h * 0.03, fill: c[0] }, h * (small ? 0.07 : 0.22), small ? 130 : 260, 6) +
    haze(y - h * 0.08) +
    mushrooms({ w, h, y: y + h * 0.15, fill: c[1] }, h * (small ? 0.12 : 0.24), small ? 190 : 390, 13) +
    haze(y + h * 0.05) +
    hills({ w, h, y: y + h * 0.26, fill: c[2] }, h * 0.06, small ? 360 : 760, -80),
  // 8. Ice: a few bergs on a still sea (phones: low ones, far away, the snow
  // of the shore before them)
  ({ w, h, y, c, small, haze, light }) => {
    if (small)
      return (
        light(w * 0.5, h * 0.79, w * 0.9, h * 0.16, 0.14) +
        iceberg(w * 0.88, h * 0.802, w * 0.5, h * 0.06, c[1]) +
        iceberg(w * 0.34, h * 0.802, w * 0.78, h * 0.115, c[0], -1) +
        haze(h * 0.66) +
        rect(0, h * 0.8, w, h * 0.2, c[1]) +
        haze(h * 0.78) +
        hills({ w, h, y: y + h * 0.125, fill: c[0] }, h * 0.045, 460, -330) +
        haze(y + h * 0.09) +
        hills({ w, h, y: y + h * 0.2, fill: c[2] }, h * 0.05, 420, -120)
      );
    const sea = h * 0.86;
    return (
      light(w * 0.5, sea, w * 0.8, h * 0.3, 0.16) +
      iceberg(w * 0.1, sea, h * 0.5, h * 0.3, c[1]) +
      iceberg(w * 0.88, sea, h * 0.56, h * 0.36, c[1], -1) +
      haze(sea - h * 0.2) +
      rect(0, sea, w, h - sea, c[2]) +
      iceberg(w * -0.005, sea + h * 0.03, h * 0.42, h * 0.5, c[0], -1) +
      iceberg(w, sea + h * 0.03, h * 0.4, h * 0.38, c[0])
    );
  },
  // 9. Volcanoes, a glow in their craters
  ({ w, h, c, small, haze, light }) => {
    const y = h * 0.98;
    const one = (x: number, wide: number, high: number, fill: string) =>
      light(x, y - high, wide * 0.42, high * 0.3, 0.24) + volcano(x, y, wide, high, fill);
    return (
      light(w * 0.5, h, w * 0.8, h * 0.34, 0.2) +
      (small
        ? one(w * 0.92, w * 1.1, h * 0.19, c[0]) + haze(h * 0.74) + one(w * 0.3, w * 1.6, h * 0.27, c[1])
        : one(w * 0.14, h * 1.1, h * 0.5, c[0]) +
          one(w * 0.87, h * 1.1, h * 0.46, c[0]) +
          haze(h * 0.5) +
          one(w * 0.012, h * 0.8, h * 0.62, c[1]) +
          one(w * 0.985, h * 0.8, h * 0.54, c[1])) +
      haze(h * 0.8) +
      hills({ w, h, y: h * 0.96, fill: c[2] }, h * 0.04, small ? 300 : 640, -80)
    );
  },
  // 10. The moon
  ({ w, h, y, c, small, haze }) =>
    hills({ w, h, y: y + h * 0.04, fill: c[0] }, h * 0.06, small ? 420 : 980) +
    haze(y) +
    hills({ w, h, y: y + h * 0.13, fill: c[1] }, h * 0.05, small ? 480 : 1200, -220) +
    craters(w, y + h * (small ? 0.09 : 0.17), h, small ? 4 : 7, 3, c[2], "#cfdcf4"),
];

const eraScene = (era: number): Scene => {
  const biome = biomeOf(era);
  const [top, low, ...grounds] = pagePalette(era);
  const { page } = biome;
  const dark = isDarkEra(era);
  return {
    top,
    bottom: grounds[2],
    draw: (w, h, id) => {
      const small = isSmall(w);
      // (phones: lower, the box covers more than half)
      const y = h * (small ? 0.76 : 0.66);
      let count = 0;
      const light: Land["light"] = (x, at, rx, ry, opacity) => glow(`${id}-l${count++}`, x, at, rx, ry, page.glow, opacity);
      const haze: Land["haze"] = (from) => mist(`${id}-h${count++}`, w, from, from + h * 0.22, mixHex(low, grounds[0], 0.35), 0.36);
      // From era 11, the same ten lands at dead of night, under an eclipse
      // (where the box leaves it in sight: over it, or under it on phones)
      const ex = w * (small ? 0.68 : 0.23);
      const ey = h * (small ? 0.67 : 0.075);
      const r = h * (small ? 0.026 : 0.034);
      const eclipse = dark
        ? light(ex, ey, r * 3.4, r * 3.4, 0.3) + circle(ex, ey, r * 1.06, page.glow, 0.5) + circle(ex, ey, r, mixHex(top, low, small ? 0.5 : 0.1))
        : "";
      return (
        sky(id, w, h, [top, mixHex(top, low, 0.6), low]) +
        stars(w, h * 0.4, (small ? 0 : 26) * (dark || page.stars ? 2 : 1)) +
        light(w * 0.5, y, w * 0.8, h * 0.4, 0.13) +
        eclipse +
        LANDS[biome.index]({ w, h, y, c: grounds, tall: h * (small ? 0.5 : 1), small, haze, light })
      );
    },
  };
};

const SCENES: Record<string, Scene> = { home, classic, babel, sprint, daily, fiesta };
export const sceneOf = (id: SceneId): Scene =>
  id.startsWith("era-")
    ? eraScene(Number(id.slice(4)))
    : id.startsWith("babel-")
      ? babelScene(id.slice(6) as BossId)
      : SCENES[id];
