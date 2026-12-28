import { describe, expect, it } from "vitest";
import {
  levelWay,
  BIOME_COUNT,
  HALF_VIEW,
  eraColor,
  hexToLch,
  levelTop,
  levelX,
  mapWindow,
  pagePalette,
  ridgePath,
  sceneStops,
  type SceneLayer,
} from "./landscape";
import { sceneOf, type SceneId } from "../../scenes/scenes";
import { BOSSES } from "../babel/bosses";

describe("INFINITO's map", () => {
  it("every level of the window has its place, in order, the eras further apart", () => {
    const win = mapWindow(8);
    expect(win.eras).toEqual([1, 2, 3, 4, 5, 6]);
    expect(win.levels).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(levelX(4) - levelX(3)).toBeGreaterThan(levelX(3) - levelX(2));
    expect(win.levels.every((l) => levelX(l) > win.left && levelX(l) < win.left + win.width)).toBe(true);
  });

  // (asked for by the user: every level on a top of its land)
  it("every level stands on a top, with lower ground at both sides", () => {
    // The ridge as points (its curves cut in pieces), then its height at x
    const points = (d: string) => {
      const out: [number, number][] = [];
      let [px, py] = [0, 0];
      for (const [, c, rest] of d.replace(/V(\S+?)(?=[A-Z])/g, "").matchAll(/([MLQC])([^A-Z]+)/g)) {
        const n = rest.trim().split(/\s+/).map(Number);
        const ends = [[px, py], ...n.reduce<number[][]>((a, v, i) => (i % 2 ? (a[a.length - 1].push(v), a) : [...a, [v]]), [])];
        for (let s = 1; s <= 24; s++) {
          let level = ends;
          while (level.length > 1)
            level = level.slice(1).map(([x, y], i) => [level[i][0] + ((x - level[i][0]) * s) / 24, level[i][1] + ((y - level[i][1]) * s) / 24]);
          if (c !== "M") out.push([level[0][0], level[0][1]]);
        }
        [px, py] = ends[ends.length - 1];
      }
      return out;
    };
    for (const at of [5, 17, 29]) {
      const win = mapWindow(at);
      const ridge = points(ridgePath(win));
      const highest = (from: number, to: number) => Math.min(...ridge.filter(([x]) => x >= from && x <= to).map(([, y]) => y));
      const lowest = (from: number, to: number) => Math.max(...ridge.filter(([x]) => x >= from && x <= to).map(([, y]) => y));
      for (const level of win.levels) {
        const [x, top] = levelTop(win, level);
        const land = `level ${level}`;
        // Its ground is right under the tile (whose foot is 5.5 below the top)…
        expect(Math.abs(highest(x - 14, x + 14) - top), land).toBeLessThanOrEqual(7);
        // …nothing around it is higher, and it goes down at both sides
        expect(highest(x - 35, x + 35), land).toBeGreaterThanOrEqual(highest(x - 28, x + 28));
        expect(lowest(x - 52, x - 14), land).toBeGreaterThan(top + 9);
        expect(lowest(x + 14, x + 52), land).toBeGreaterThan(top + 9);
      }
    }
  });

  // (asked for by the user: the same top three times didn't look natural)
  it("no land repeats a top, and its levels aren't all at one height", () => {
    const seen = new Set<string>();
    for (let era = 1; era <= BIOME_COUNT; era++) {
      const win = mapWindow(era * 3 - 1);
      const shape = ridgePath(win);
      for (const level of [0, 1, 2].map((i) => era * 3 - 2 + i)) {
        const [x, y] = levelTop(win, level);
        const near = [...shape.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)]
          .map((m) => [Math.round(Number(m[1]) - x), Math.round(Number(m[2]) - y)])
          .filter(([dx]) => Math.abs(dx) <= 26);
        const key = near.join("|");
        expect(seen.has(key), `level ${level}`).toBe(false);
        seen.add(key);
      }
      const ys = [0, 1, 2].map((i) => levelTop(win, era * 3 - 2 + i)[1]);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(4);
    }
    expect(seen.size).toBe(BIOME_COUNT * 3);
  });

  it("the first eras and the last ones have a window too", () => {
    expect(mapWindow(1).eras[0]).toBe(1);
    expect(mapWindow(100).eras).toEqual([31, 32, 33, 34, 35, 36, 37]);
    // (no gap at either side, on any level: the first ones had one)
    for (let l = 1; l <= 40; l++) {
      const win = mapWindow(l);
      expect(levelX(l) - win.left).toBeGreaterThan(HALF_VIEW);
      expect(win.left + win.width - levelX(l)).toBeGreaterThan(HALF_VIEW);
    }
    // (asked for by the user: ten lands before one comes back, and then darker)
    expect(new Set(Array.from({ length: 10 }, (_, i) => eraColor(i + 1))).size).toBe(BIOME_COUNT);
    expect(BIOME_COUNT).toBe(10);
    for (let era = 1; era <= 10; era++)
      pagePalette(era + 10).forEach((c, i) => expect(hexToLch(c)[0]).toBeLessThan(hexToLch(pagePalette(era)[i])[0]));
    expect(sceneOf("era-13").draw(1440, 900, "x")).not.toMatch(/NaN|undefined/);
    for (const level of [1, 17, 28, 100]) expect(ridgePath(mapWindow(level))).not.toMatch(/NaN|undefined/);
  });

  // (asked for by the user: atmosphere, nothing to read nor to look at)
  it("no page has letters or numbers behind it", () => {
    const all: SceneId[] = ["home", "classic", "babel", ...BOSSES.map((b) => `babel-${b.id}` as SceneId), "sprint", "daily", "fiesta", ...Array.from({ length: 20 }, (_, i) => `era-${i + 1}` as SceneId)];
    for (const id of all)
      for (const [w, h] of [[1440, 900], [390, 844]]) expect(sceneOf(id).draw(w, h, "x"), id).not.toMatch(/<text|NaN|undefined/);
  });

  // (asked for by the user: the phones' status bar goes on into the page)
  it("every page starts, at the top, in the colour given to the status bar", () => {
    for (const id of ["home", "classic", "babel", ...BOSSES.map((b) => `babel-${b.id}`), "sprint", "daily", "era-3", "era-14"] as SceneId[])
      expect(sceneOf(id).draw(390, 844, "x"), id).toContain(`<stop offset="0" stop-color="${sceneOf(id).top}"/>`);
    // (FIESTA: over its sky, the curtain's rail, right across and painted last)
    for (const w of [390, 1440])
      expect(sceneOf("fiesta").draw(w, 844, "x")).toMatch(
        new RegExp(`<rect x="0" y="0" width="${w}" height="\\d+" rx="0" fill="${sceneOf("fiesta").top}" opacity="1"/>$`),
      );
  });

  // (asked for by the user: never through white, nor the game's own purple)
  it("from an era to the next, always a colour and never purple", () => {
    for (let level = 1; level <= 66; level += 3)
      for (const layer of [0, 1, 2, 3] as SceneLayer[]) {
        let before = -1;
        for (const [x, color] of sceneStops(mapWindow(level), layer)) {
          expect(x).toBeGreaterThanOrEqual(before);
          before = x;
          const [light, chroma, hue] = hexToLch(color);
          const degrees = ((hue * 180) / Math.PI + 360) % 360;
          // (almost black, no screen tells its colour)
          if (light > 0.16) expect(chroma, color).toBeGreaterThan(0.025);
          expect(light, color).toBeLessThan(0.86);
          expect(degrees > 275 && degrees < 345, `${color} ${degrees}`).toBe(false);
        }
      }
  });
});

describe("the way of a game's start (JourneyStart)", () => {
  it("has era 1's levels from the first one, each further on, and one more", () => {
    const { tiles, from, to } = levelWay(2, 2);
    expect(tiles.map((x) => x.level)).toEqual([1, 2, 3, 4]);
    expect(tiles.every((x, i) => !i || x.x > tiles[i - 1].x)).toBe(true);
    expect(from).toBeLessThan(to);
  });
  it("the walk between levels still shows only the next one ahead", () => {
    expect(levelWay(5).tiles.map((x) => x.level)).toEqual([3, 4, 5, 6]);
  });
});
