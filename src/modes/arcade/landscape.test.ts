import { describe, expect, it } from "vitest";
import {
  BIOME_COUNT,
  HALF_VIEW,
  eraColor,
  hexToLch,
  levelX,
  mapWindow,
  pagePalette,
  ridgePath,
  sceneStops,
  type SceneLayer,
} from "./landscape";
import { sceneOf, type SceneId } from "../../scenes/scenes";

describe("INFINITO's map", () => {
  it("every level of the window has its place, in order, the eras further apart", () => {
    const win = mapWindow(8);
    expect(win.eras).toEqual([1, 2, 3, 4, 5, 6]);
    expect(win.levels).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(levelX(4) - levelX(3)).toBeGreaterThan(levelX(3) - levelX(2));
    expect(win.levels.every((l) => levelX(l) > win.left && levelX(l) < win.left + win.width)).toBe(true);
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
    const all: SceneId[] = ["home", "classic", "babel", "sprint", "daily", "fiesta", ...Array.from({ length: 20 }, (_, i) => `era-${i + 1}` as SceneId)];
    for (const id of all)
      for (const [w, h] of [[1440, 900], [390, 844]]) expect(sceneOf(id).draw(w, h, "x"), id).not.toMatch(/<text|NaN|undefined/);
  });

  // (asked for by the user: the phones' status bar goes on into the page)
  it("every page starts, at the top, in the colour given to the status bar", () => {
    for (const id of ["home", "classic", "babel", "sprint", "daily", "era-3", "era-14"] as SceneId[])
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
