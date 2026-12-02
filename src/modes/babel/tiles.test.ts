import { describe, expect, it } from "vitest";

import { drawSpecialTiles, markSpecialTiles, tileRewards, tilesForFloor } from "./tiles";

const tile = (letter: string, extra = {}) => ({
  letter,
  isFake: false,
  isHidden: false,
  isDark: false,
  isCommon: false,
  isStill: false,
  isMirrored: false,
  ...extra,
});

describe("BABEL special tiles", () => {
  it("none on floor 1 nor the boss; one on 2–5, two on 6–9, a coin on the extra floor", () => {
    expect(tilesForFloor(1, false)).toBe(0);
    expect(tilesForFloor(3, false)).toBe(1);
    expect(tilesForFloor(7, false)).toBe(2);
    expect(tilesForFloor(10, false)).toBe(0);
    expect(tilesForFloor(6, true)).toBe(1);
    const [bonus] = drawSpecialTiles("casera", 0, ["casa", "sera"], 1, true);
    expect(bonus.kind).toBe("coin");
  });

  it("never the hidden letter; two tiles: different letters and kinds", () => {
    for (let i = 0; i < 50; i++) {
      const tiles = drawSpecialTiles("ramitos", 0, ["mito", "ramo", "tios", "mitos"], 2);
      expect(tiles).toHaveLength(2);
      expect(tiles.some((t) => t.letter === "r")).toBe(false);
      expect(tiles[0].letter).not.toBe(tiles[1].letter);
      expect(tiles[0].kind).not.toBe(tiles[1].kind);
    }
  });

  it("marks one tile per letter (not the fake one) and sums what words give", () => {
    const board = [tile("a", { isFake: true }), tile("a"), tile("s"), tile("a")];
    const marked = markSpecialTiles(board, [{ letter: "a", kind: "x2" }]);
    expect(marked.map((l) => l.special)).toEqual([undefined, "x2", undefined, undefined]);
    const specials = [
      { letter: "a", kind: "x2" as const },
      { letter: "s", kind: "coin" as const },
    ];
    expect(tileRewards("casa", specials)).toEqual({ double: true, coins: 1, seconds: 0 });
    expect(tileRewards("pito", specials)).toEqual({ double: false, coins: 0, seconds: 0 });
  });
});
