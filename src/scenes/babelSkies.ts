/**
 * BABEL's skies: every tower has the one of the boss waiting at its top. The
 * same sky behind the drawn tower (atoms/BabelSky: beside the screens, the
 * climb) and, darker, on the page (scenes.ts, `babel-<boss>`). As every
 * scene: a soft sky, a light and one big quiet shape that says whose it is.
 */
import type { CSSProperties } from "react";

import type { BossId } from "../modes/babel/bosses";
import { circle, glow, mist, sky } from "./draw";

const n = (v: number) => +v.toFixed(1);

/** The shape's middle, its size, and the colours it has to draw with */
interface Spot {
  id: string;
  w: number;
  h: number;
  x: number;
  y: number;
  r: number;
  /** Strong enough to be seen, never more */
  soft: number;
}

export interface BabelSky {
  /** The page: above, the middle, the horizon; the towers far away, the haze
   *  and the ground */
  page: { sky: [string, string, string]; tower: string; haze: string; ground: string };
  /** Behind the drawn tower: brighter (its box is purple) */
  near: { sky: [string, string, string]; ground: string };
  /** The light, and the shape's colour */
  light: string;
  art: (s: Spot, light: string) => string;
}

const ring = (x: number, y: number, r: number, color: string, width: number, opacity: number) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${color}" stroke-width="${n(width)}" opacity="${opacity}"/>`;

/** A cloud: three round tops on a flat foot */
const cloud = (x: number, y: number, s: number, fill: string, opacity: number) =>
  `<path d="M${n(x - s)} ${n(y)}a${n(s * 0.34)} ${n(s * 0.34)} 0 0 1 ${n(s * 0.18)} ${n(-s * 0.66)}a${n(s * 0.5)} ${n(s * 0.5)} 0 0 1 ${n(s * 0.94)} ${n(-s * 0.12)}a${n(s * 0.36)} ${n(s * 0.36)} 0 0 1 ${n(s * 0.7)} ${n(s * 0.3)}a${n(s * 0.25)} ${n(s * 0.25)} 0 0 1 ${n(s * 0.1)} ${n(s * 0.48)}Z" fill="${fill}" opacity="${opacity}"/>`;

/** El Silenciador: a great full moon over a still night */
const moon: BabelSky["art"] = ({ id, x, y, r, soft }, light) =>
  glow(`${id}-m`, x, y, r * 2.6, r * 2.6, light, 0.34 * soft) + circle(x, y, r, light, 0.42 * soft) + circle(x - r * 0.3, y - r * 0.2, r * 0.2, "#fff", 0.1 * soft) + circle(x + r * 0.34, y + r * 0.26, r * 0.28, "#fff", 0.08 * soft);

/** El Apagón: the light gone, only its rim is left */
const eclipse: BabelSky["art"] = ({ id, x, y, r, soft }, light) =>
  glow(`${id}-m`, x, y, r * 2.8, r * 2.8, light, 0.5 * soft) + circle(x, y, r * 1.07, light, 0.75 * soft) + circle(x, y, r, "#0a0614", 0.96);

/** El Remolino: the storm turning */
const storm: BabelSky["art"] = ({ x, y, r, soft }, light) => {
  let out = "";
  for (let arm = 0; arm < 3; arm++) {
    let d = "";
    for (let i = 0; i <= 22; i++) {
      const a = (arm * 2 * Math.PI) / 3 + i * 0.21;
      const q = r * (0.16 + i * 0.075);
      d += `${i ? "L" : "M"}${n(x + Math.cos(a) * q)} ${n(y + Math.sin(a) * q * 0.72)}`;
    }
    out += `<path d="${d}" fill="none" stroke="${light}" stroke-width="${n(r * 0.24)}" stroke-linecap="round" stroke-linejoin="round" opacity="${n(0.26 * soft * 10) / 10}"/>`;
  }
  return out;
};

/** El Ladrón: a thin moon, the night to steal in */
const crescent: BabelSky["art"] = ({ id, x, y, r, soft }, light) =>
  glow(`${id}-m`, x, y, r * 2.4, r * 2.4, light, 0.3 * soft) +
  `<path d="M${n(x + r * 0.35)} ${n(y - r * 0.94)}A${n(r)} ${n(r)} 0 1 0 ${n(x + r * 0.94)} ${n(y + r * 0.35)}A${n(r * 0.8)} ${n(r * 0.8)} 0 0 1 ${n(x + r * 0.35)} ${n(y - r * 0.94)}Z" fill="${light}" opacity="${n(0.7 * soft * 10) / 10}"/>`;

/** La Niebla: banks of it, one over another */
const banks: BabelSky["art"] = ({ w, h, x, y, r, soft }, light) =>
  [
    [x, y, 1.7, 0.2],
    [w - x, y + r * 2.2, 2.1, 0.17],
    [x * 0.8, y + r * 4.6, 2.4, 0.15],
    [w - x * 0.6, y + r * 7, 2.6, 0.13],
  ]
    .filter(([, at]) => at < h)
    .map(([cx, cy, s, o]) => cloud(cx, cy, r * s, light, n(o * soft * 100) / 100))
    .join("");

/** El Eco: a voice going out, ring after ring */
const rings: BabelSky["art"] = ({ id, x, y, r, soft }, light) =>
  glow(`${id}-m`, x, y, r * 2.2, r * 2.2, light, 0.24 * soft) +
  circle(x, y, r * 0.4, light, 0.3 * soft) +
  [0.95, 1.6, 2.35, 3.2].map((k, i) => ring(x, y, r * k, light, r * 0.16, +((0.24 - i * 0.045) * soft).toFixed(3))).join("");

/** El Camaleón: big leaves coming in from the sides */
const leaves: BabelSky["art"] = ({ w, x, y, r, soft }, light) => {
  const leaf = (cx: number, cy: number, s: number, turn: number, o: number) =>
    `<g transform="translate(${n(cx)} ${n(cy)}) rotate(${turn})" opacity="${n(o * soft * 100) / 100}"><path d="M0 0C${n(s * 0.55)} ${n(-s * 0.7)} ${n(s * 1.6)} ${n(-s * 0.62)} ${n(s * 2.4)} 0C${n(s * 1.6)} ${n(s * 0.62)} ${n(s * 0.55)} ${n(s * 0.7)} 0 0Z" fill="${light}"/><path d="M${n(s * 0.2)} 0H${n(s * 2)}" stroke="#10301f" stroke-opacity=".5" stroke-width="${n(s * 0.07)}" stroke-linecap="round"/></g>`;
  const left = x < w / 2 ? -r * 0.5 : w + r * 0.5;
  const flip = x < w / 2 ? 0 : 180;
  const other = w - left;
  const turn = (a: number) => flip + (flip ? -a : a);
  const back = (a: number) => 180 - flip + (flip ? a : -a);
  return (
    leaf(left, y - r * 0.7, r, turn(26), 0.42) +
    leaf(left, y + r * 0.7, r * 1.15, turn(-8), 0.34) +
    leaf(other, y + r * 3.4, r * 1.1, back(-20), 0.36) +
    leaf(other, y + r * 4.8, r * 0.95, back(12), 0.28)
  );
};

/** La Hidra: its necks out of the water, thick below, with horned heads */
const necks: BabelSky["art"] = ({ w, h, x, y, r, soft }, light) => {
  const side = x < w / 2 ? 1 : -1;
  // (looking at the tower; `s`: how big, `up`: its head's height)
  const neck = (from: number, up: number, s: number, o: number) => {
    const at = (px: number, py: number) => `${n(from + side * px * s)} ${n(up + py * s)}`;
    const foot = Math.max(h, up + 5 * s);
    return (
      `<path d="M${n(from - side * s * 0.75)} ${n(foot)}C${at(-1.5, 3.4)} ${at(-1.35, 0.9)} ${at(-0.5, 0.05)}` +
      // (the horn, the brow and the snout; the jaw, open; the throat)
      `L${at(-0.95, -0.75)}L${at(0, -0.3)}Q${at(0.75, -0.32)} ${at(1.5, 0.18)}Q${at(1.62, 0.42)} ${at(1.36, 0.46)}L${at(0.62, 0.42)}L${at(1.12, 0.74)}Q${at(0.98, 0.98)} ${at(0.5, 0.86)}` +
      `C${at(-0.35, 0.8)} ${at(-0.3, 3)} ${n(from + side * s * 0.75)} ${n(foot)}Z" fill="${light}" opacity="${n(o * soft * 100) / 100}"/>`
    );
  };
  return neck(x - side * r * 1.7, y + r * 3.6, r * 0.75, 0.14) + neck(x + side * r * 0.9, y + r * 2.2, r * 0.9, 0.18) + neck(x - side * r * 0.1, y, r * 1.1, 0.26);
};

/** El Murciélago: a great bat, wings open, over a red dusk */
const bat: BabelSky["art"] = ({ id, w, x, y, r, soft }, light) => {
  // (its wings are wide: a bit in from the edge)
  const cx = x < w / 2 ? x + r * 0.7 : x - r * 0.7;
  const at = (px: number, py: number) => `${n(cx + px * r * 0.8)} ${n(y + py * r * 0.8)}`;
  const wing = (s: number) =>
    `M${at(0, -0.3)}C${at(s * 0.5, -0.5)} ${at(s * 1.2, -1.05)} ${at(s * 2.1, -0.75)}C${at(s * 1.85, -0.35)} ${at(s * 1.8, 0.1)} ${at(s * 1.9, 0.5)}Q${at(s * 1.45, 0.15)} ${at(s * 1.05, 0.55)}Q${at(s * 0.7, 0.3)} ${at(0, 1.1)}Z`;
  const head = `M${at(-0.34, 0.2)}L${at(-0.4, -0.85)}L${at(-0.14, -0.55)}L${at(0.14, -0.55)}L${at(0.4, -0.85)}L${at(0.34, 0.2)}Z`;
  return (
    glow(`${id}-m`, cx, y, r * 2.6, r * 2.6, light, 0.34 * soft) +
    `<g fill="${light}" opacity="${n(3.4 * soft) / 10}"><path d="${wing(1)}"/><path d="${wing(-1)}"/><path d="${head}"/></g>`
  );
};

export const BABEL_SKIES: Record<BossId, BabelSky> = {
  silencer: {
    page: { sky: ["#131a3f", "#2b3568", "#5b5f92"], tower: "#262c5a", haze: "#6a6a9c", ground: "#1a1f45" },
    near: { sky: ["#2a3580", "#4b5cb0", "#8d95d8"], ground: "#1a1f55" },
    light: "#e6e9ff",
    art: moon,
  },
  blackout: {
    page: { sky: ["#07060f", "#17101f", "#43261c"], tower: "#140d18", haze: "#50301f", ground: "#0b0810" },
    near: { sky: ["#0f0b1c", "#241a35", "#5a3a2c"], ground: "#0b0713" },
    light: "#ffcc1f",
    art: eclipse,
  },
  whirl: {
    page: { sky: ["#06283a", "#0e4a5c", "#1c7a80"], tower: "#0c3a48", haze: "#2a8a8a", ground: "#07303a" },
    near: { sky: ["#0c4a6a", "#14758c", "#36b4b4"], ground: "#083544" },
    light: "#8ffaf0",
    art: storm,
  },
  thief: {
    page: { sky: ["#1f1238", "#46234a", "#8a4030"], tower: "#3a1c3c", haze: "#8a4632", ground: "#27122c" },
    near: { sky: ["#3a1c66", "#7c3a72", "#e0804a"], ground: "#2c0f3c" },
    light: "#ffd9a0",
    art: crescent,
  },
  fog: {
    page: { sky: ["#2c2648", "#4c4470", "#857aa8"], tower: "#4a4270", haze: "#a094c4", ground: "#332c52" },
    near: { sky: ["#584a90", "#7f6fbe", "#b9abe6"], ground: "#332a60" },
    light: "#efe8ff",
    art: banks,
  },
  echo: {
    page: { sky: ["#0a2a24", "#17503a", "#5a7a34"], tower: "#14402f", haze: "#5c7c3a", ground: "#0c3024" },
    near: { sky: ["#0f4a44", "#1f8058", "#8cc455"], ground: "#0b352c" },
    light: "#d8ffb0",
    art: rings,
  },
  chameleon: {
    page: { sky: ["#3a1622", "#7a3030", "#c06a3a"], tower: "#5a2430", haze: "#c0703e", ground: "#33121e" },
    near: { sky: ["#7a2a3c", "#cc5a48", "#f5a85a"], ground: "#4a1428" },
    light: "#b6e04a",
    art: leaves,
  },
  hydra: {
    page: { sky: ["#081a3e", "#123a70", "#2a68a0"], tower: "#0f2f5c", haze: "#3474a8", ground: "#0a234a" },
    near: { sky: ["#12367c", "#2060ae", "#5aa8e0"], ground: "#0c2658" },
    light: "#a8dcff",
    art: necks,
  },
  bat: {
    page: { sky: ["#22082e", "#521444", "#98325a"], tower: "#3c1038", haze: "#a03c60", ground: "#260a2a" },
    near: { sky: ["#48104c", "#922460", "#e0607c"], ground: "#340c3a" },
    light: "#ffc0d4",
    art: bat,
  },
};

/** The ground the drawn tower stands on, as its sky's (a style) */
export const skyGround = (boss: string | null) =>
  boss && boss in BABEL_SKIES ? ({ "--ground-fill": BABEL_SKIES[boss as BossId].near.ground } as CSSProperties) : undefined;

/** The sky behind the drawn tower, for a window of w × h (the shape on its
 *  right, up where the tower is narrow; wide: beside the camera) */
export const nearSky = (boss: BossId, w: number, h: number, id: string) => {
  const { near, light, art } = BABEL_SKIES[boss];
  const wide = w > h;
  const r = wide ? h * 0.13 : Math.min(w * 0.23, h * 0.075);
  return (
    sky(id, w, h, near.sky) +
    glow(`${id}-g`, w * 0.5, h, w * (wide ? 0.7 : 1.4), h * 0.45, light, 0.2) +
    art({ id, w, h, x: wide ? w * 0.84 : w * 0.86, y: wide ? h * 0.24 : h * 0.12, r, soft: 1 }, light) +
    mist(`${id}-n`, w, h * 0.7, h, near.sky[2], 0.5)
  );
};
