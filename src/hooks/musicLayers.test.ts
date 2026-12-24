import { describe, expect, it } from "vitest";

import { FLOORS } from "../modes/babel/floors";
import { BOSS_FLOOR, layerGains, partyLevel, towerRate, tuneRate } from "./musicLayers";

const MIX = [0.6, 0.36, 0.42, 0.3];
const total = (level: number, boost: 0 | 1 | 2 = 0) => layerGains(MIX, level, boost).reduce((n, g) => n + g, 0);

describe("music layers", () => {
  it("starts with the base alone and brings one in at levels 3, 5 and 8", () => {
    expect([1, 3, 5, 8].map((l) => layerGains(MIX, l).filter((g) => g > 0).length)).toEqual([1, 2, 3, 4]);
  });
  it("never goes down as the levels go up, and is all in at 10", () => {
    for (let l = 1; l < 30; l++) expect(total(l + 1)).toBeGreaterThanOrEqual(total(l));
    expect(total(30)).toBe(total(10));
  });
  it("is stronger in MODO LEXIO and more in SÚPER LEXIO, at any level, without clipping", () => {
    for (const l of [1, 4, 10, 40]) {
      expect(total(l, 1)).toBeGreaterThan(total(l));
      expect(total(l, 2)).toBeGreaterThan(total(l, 1));
      expect(total(l, 2)).toBeLessThan(1);
    }
  });
  it("goes a little faster each level, up to a limit", () => {
    expect(tuneRate(1)).toBe(1);
    expect(tuneRate(10)).toBeCloseTo(1.063);
    expect(tuneRate(40)).toBe(tuneRate(15));
  });
  it("goes up a semitone only on BABEL's last floor", () => {
    expect(BOSS_FLOOR).toBe(FLOORS);
    expect([1, 9].map(towerRate)).toEqual([1, 1]);
    expect(towerRate(FLOORS)).toBeCloseTo(1.0595);
  });
  it("fills up along a FIESTA party, whole for its last game", () => {
    for (const games of [3, 5, 20]) {
      expect(partyLevel(0, games)).toBe(1);
      expect(partyLevel(games - 1, games)).toBe(10);
    }
    expect(partyLevel(0, 0)).toBe(1);
  });
});
