import { describe, expect, it } from "vitest";

import type ShuffledWordObjectType from "../types/ShuffledWordObject";
import { acceptTyping, allowedLetters, isBoardLetter, keyboardRows } from "./keyboardLetters";

const tile = (letter: string, extra: Partial<ShuffledWordObjectType> = {}): ShuffledWordObjectType => ({
  letter,
  isFake: false,
  isHidden: false,
  isDark: false,
  isCommon: false,
  isStill: false,
  isMirrored: false,
  ...extra,
});

const NONE = {};
const board = [tile("c"), tile("a"), tile("s"), tile("a")];

describe("allowedLetters", () => {
  it("no challenges: the board's letters, counted, from the start", () => {
    expect(allowedLetters(board, NONE, 90, 50)).toEqual({ c: 1, a: 2, s: 1 });
  });

  it("a hidden letter before the reveal: everything (nothing given away)", () => {
    const tiles = [...board.slice(0, 3), tile("a", { isHidden: true })];
    expect(allowedLetters(tiles, { hidden: true }, 90, 50)).toBeNull();
    expect(allowedLetters(tiles, { hidden: true }, 40, 50)).toEqual({ c: 1, a: 2, s: 1 });
  });

  it("the fake letter: everything before, left out after the reveal", () => {
    const tiles = [...board, tile("z", { isFake: true })];
    expect(allowedLetters(tiles, { fake: true }, 90, 50)).toBeNull();
    expect(allowedLetters(tiles, { fake: true }, 50, 50)).toEqual({ c: 1, a: 2, s: 1 });
  });

  it("a challenge flag on a tile without the mechanic changes nothing", () => {
    const tiles = [tile("c", { isDark: true }), ...board.slice(1)];
    expect(allowedLetters(tiles, { dark: false }, 90, 50)).toEqual({ c: 1, a: 2, s: 1 });
  });

  it("BABEL tile effects: everything", () => {
    expect(allowedLetters(board, NONE, 90, 50, { stolenTiles: true })).toBeNull();
  });
});

describe("typing", () => {
  const counts = { c: 1, a: 2, s: 1 };

  it("only letters on the board, as many times as wanted", () => {
    expect(isBoardLetter("c", counts)).toBe(true);
    expect(isBoardLetter("z", counts)).toBe(false);
    expect(isBoardLetter("z", null)).toBe(true);
    expect(acceptTyping("cas", "casa", counts)).toBe(true);
    expect(acceptTyping("casa", "casas", counts)).toBe(true);
    expect(acceptTyping("ca", "caz", counts)).toBe(false);
    expect(acceptTyping("casa", "cas", counts)).toBe(true);
  });

  it("letters typed before the reveal stay; new ones must be on the board", () => {
    // "z" was the fake letter, typed before it showed
    expect(acceptTyping("z", "zc", counts)).toBe(true);
    expect(acceptTyping("zc", "zcz", counts)).toBe(false);
  });
});

describe("keyboardRows", () => {
  it("Ñ only in Spanish", () => {
    expect(keyboardRows("es")[1]).toContain("ñ");
    expect(keyboardRows("en")[1]).not.toContain("ñ");
    expect(keyboardRows("en")[1]).toHaveLength(9);
  });
});
