import { describe, expect, it } from "vitest";

import { giftHints } from "./giftHints";

const tile = (letter: string, flags: Partial<Record<"isHidden" | "isDark" | "isFake" | "isLightning", boolean>> = {}) => ({
  letter,
  isHidden: false,
  isDark: false,
  isFake: false,
  isLightning: false,
  ...flags,
});

describe("giftHints", () => {
  const words = ["arde", "ares", "dare", "eras", "rase", "sera", "ardes"];

  it("places one board letter in four words", () => {
    const hints = giftHints("ardes".split("").map((l) => tile(l)), words);
    expect(hints).toHaveLength(4);
    const letters = new Set(hints.map((h) => h.word[h.index]));
    expect(letters.size).toBe(1);
    expect(new Set(hints.map((h) => h.word)).size).toBe(4);
  });

  it("is the same on every device (same board, same gift)", () => {
    const a = giftHints("ardes".split("").map((l) => tile(l)), words);
    const b = giftHints("ardes".split("").map((l) => tile(l)), [...words].reverse());
    expect(b).toEqual(a);
  });

  it("never gives away a hidden, dark, fake or RELÁMPAGO letter", () => {
    const board = [tile("a", { isHidden: true }), tile("r", { isDark: true }), tile("d", { isLightning: true }), tile("e"), tile("s"), tile("x", { isFake: true })];
    const hints = giftHints(board, words);
    for (const h of hints) expect(["e", "s"]).toContain(h.word[h.index]);
  });

  it("nothing when every letter is secret", () => {
    expect(giftHints([tile("a", { isHidden: true })], ["abra"])).toEqual([]);
  });
});
