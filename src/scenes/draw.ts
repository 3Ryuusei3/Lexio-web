/**
 * What the pages' illustrations are drawn with (scenes.ts): SVG as text, for
 * a window of w × h pixels. Everything still, no outlines, tones close to
 * each other: they are the background, the boxes go on top. The "random"
 * ones have a seed: the same drawing every time.
 */
export const seeded = (seed: number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const n = (v: number) => +v.toFixed(1);
/** Phones: everything smaller, but not as much as the window is */
export const isSmall = (w: number) => w < 600;

export const sky = (id: string, w: number, h: number, stops: string[]) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops
    .map((c, i) => `<stop offset="${n(i / (stops.length - 1))}" stop-color="${c}"/>`)
    .join("")}</linearGradient></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;

export const circle = (x: number, y: number, r: number, fill: string, opacity = 1) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" opacity="${opacity}"/>`;

export const rect = (x: number, y: number, w: number, h: number, fill: string, opacity = 1, rx = 0) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" fill="${fill}" opacity="${opacity}"/>`;

/** A letter tile with nothing on it (its middle at x, y) */
export const blankTile = (x: number, y: number, s: number, turn: number, fill: string, opacity: number) =>
  `<rect x="${n(-s / 2)}" y="${n(-s / 2)}" width="${s}" height="${s}" rx="${n(s * 0.24)}" fill="${fill}" opacity="${opacity}" transform="translate(${n(x)} ${n(y)}) rotate(${turn})"/>`;

/** Little tiles for stars */
export const stars = (w: number, h: number, count: number, seed = 7) => {
  const r = seeded(seed);
  let out = "";
  for (let i = 0; i < count; i++) {
    const s = 2 + r() * 2;
    out += rect(r() * w, r() * h, s, s, "#fff6dc", +(0.1 + r() * 0.22).toFixed(2), 1);
  }
  return out;
};

/** A soft light: its colour, less and less */
export const glow = (id: string, x: number, y: number, rx: number, ry: number, color: string, opacity: number) =>
  `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/><stop offset=".5" stop-color="${color}" stop-opacity="${+(opacity * 0.42).toFixed(3)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="url(#${id})"/>`;

/** Mist at the foot of a ground, before the one in front of it */
export const mist = (id: string, w: number, from: number, to: number, color: string, opacity: number) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}" stop-opacity="${opacity}"/></linearGradient></defs>${rect(0, from, w, to - from, `url(#${id})`)}`;

// ── Grounds: a line across the window, filled down to the bottom ──────────
const ground = (from: number, y: number, line: string, fill: string, h: number) =>
  `<path d="M${n(from)} ${n(h + 20)}V${n(y)}${line}V${n(h + 20)}Z" fill="${fill}"/>`;

export type Ground = { w: number; h: number; y: number; fill: string };

export const hills = ({ w, h, y, fill }: Ground, height: number, step: number, offset = 0) => {
  let d = "";
  for (let x = offset - step; x < w + step; x += step)
    d += `Q${n(x + step / 2)} ${n(y - height)} ${n(x + step)} ${n(y)}`;
  return ground(offset - step, y, d, fill, h);
};
/** The same points over and over: [part of the step, height] */
export const peaks = ({ w, h, y, fill }: Ground, step: number, points: [number, number][]) => {
  let d = "";
  for (let x = -40; x < w + step; x += step)
    for (const [px, py] of points) d += `L${n(x + px * step)} ${n(y - py)}`;
  return ground(-40, y, d, fill, h);
};
export const pines = ({ w, h, y, fill }: Ground, height: number, step: number, seed: number) => {
  const r = seeded(seed);
  let d = "";
  for (let x = -20; x < w + step; ) {
    const s = step * (0.75 + r() * 0.6);
    d += `L${n(x)} ${n(y)}L${n(x + s / 2)} ${n(y - height * (0.6 + r() * 0.5))}L${n(x + s)} ${n(y)}`;
    x += s * 0.9;
  }
  return ground(-20, y, d, fill, h);
};
export const waves = ({ w, h, y, fill }: Ground, height: number, step: number, offset = 0) => {
  let d = "";
  for (let x = offset - step; x < w + step; x += step)
    d += `Q${n(x + step * 0.3)} ${n(y - height)} ${n(x + step * 0.6)} ${n(y - height * 0.55)}Q${n(x + step * 0.5)} ${n(y)} ${n(x + step)} ${n(y)}`;
  return ground(offset - step, y, d, fill, h);
};
export const city = ({ w, h, y, fill }: Ground, height: number, step: number, seed: number) => {
  const r = seeded(seed);
  let d = "";
  for (let x = -20; x < w + step; ) {
    const s = step * (0.6 + r() * 0.8);
    d += `H${n(x)}V${n(y - height * (0.25 + r() * 0.75))}H${n(x + s)}V${n(y)}`;
    x += s;
  }
  return ground(-20, y, d, fill, h);
};
/** Big mushrooms, each on its stem: only their shape */
export const mushrooms = ({ w, h, y, fill }: Ground, height: number, step: number, seed: number) => {
  const r = seeded(seed);
  let out = ground(-20, y, `L${w + 20} ${n(y)}`, fill, h);
  for (let x = step * -0.2; x < w + step; x += step * (0.8 + r() * 0.8)) {
    const cap = step * (0.3 + r() * 0.16);
    const top = y - height * (0.45 + r() * 0.55);
    out += `<path d="M${n(x - cap * 0.2)} ${n(y + 4)}L${n(x - cap * 0.14)} ${n(top)}H${n(x + cap * 0.14)}L${n(x + cap * 0.2)} ${n(y + 4)}Z" fill="${fill}"/><path d="M${n(x - cap)} ${n(top)}A${n(cap)} ${n(cap * 0.82)} 0 0 1 ${n(x + cap)} ${n(top)}Q${n(x)} ${n(top + cap * 0.22)} ${n(x - cap)} ${n(top)}Z" fill="${fill}"/>`;
  }
  return out;
};
/** Points as parts of a box (x from its middle, y up from its foot) */
const shape = (x: number, y: number, w: number, h: number, points: [number, number][]) =>
  `M${points.map(([px, py]) => `${n(x + px * w)} ${n(y - py * h)}`).join("L")}Z`;

/** An iceberg on the water: two tones, and what the water shows of it */
export const iceberg = (x: number, y: number, w: number, h: number, fill: string, flip = 1) => {
  const W = w * flip;
  const body: [number, number][] = [[-0.5, 0], [-0.44, 0.3], [-0.27, 0.42], [-0.17, 0.78], [-0.04, 1], [0.1, 0.84], [0.19, 0.52], [0.36, 0.4], [0.5, 0]];
  return (
    `<path d="${shape(x, y, W, -h * 0.42, body)}" fill="${fill}" opacity=".16"/>` +
    `<path d="${shape(x, y, W, h, body)}" fill="${fill}"/>` +
    `<path d="${shape(x, y, W, h, [[-0.04, 1], [0.1, 0.84], [0.19, 0.52], [0.36, 0.4], [0.5, 0], [0.1, 0], [0.03, 0.36], [0.07, 0.62]])}" fill="#04203c" opacity=".14"/>`
  );
};
/** A volcano (its middle, its foot): only the cone, open at the top */
export const volcano = (x: number, y: number, wide: number, high: number, fill: string) => {
  const c = wide * 0.085;
  const top = y - high;
  return `<path d="M${n(x - wide / 2)} ${n(y)}Q${n(x - wide * 0.17)} ${n(y - high * 0.3)} ${n(x - c)} ${n(top)}Q${n(x)} ${n(top + high * 0.05)} ${n(x + c)} ${n(top)}Q${n(x + wide * 0.17)} ${n(y - high * 0.3)} ${n(x + wide / 2)} ${n(y)}Z" fill="${fill}"/>`;
};
/** The moon's ground: craters lying on it */
export const craters = (w: number, y: number, h: number, count: number, seed: number, dark: string, light: string) => {
  const r = seeded(seed);
  let out = "";
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count;
    const x = ((i * 0.618 + r() * 0.1) % 1) * w;
    const cy = y + (h - y) * k;
    const rx = (14 + 62 * k) * (isSmall(w) ? 0.7 : 1.3) * (0.7 + r() * 0.6);
    out += `<ellipse cx="${n(x)}" cy="${n(cy + rx * 0.07)}" rx="${n(rx * 1.08)}" ry="${n(rx * 0.36)}" fill="${light}" opacity=".1"/><ellipse cx="${n(x)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(rx * 0.3)}" fill="${dark}"/>`;
  }
  return out;
};
