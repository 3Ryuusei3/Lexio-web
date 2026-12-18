import { describe, expect, it } from "vitest";

import { boardPointsOf, goldHintBonus, goldHintWords, goldenBonus, pickGoldHints } from "./golden";

describe("golden hints", () => {
  const missing = ["ande", "aune", "anude", "dueña", "adueñen"];

  it("gives n words, never an excluded one, mid-sized first", () => {
    const got = pickGoldHints(missing, [], 2, ["dueña"]);
    expect(got).toHaveLength(2);
    expect(goldHintWords(got)).not.toContain("dueña");
    // (5+ letters, not the longest: anude first; then a shorter one)
    expect(goldHintWords(got)[0]).toBe("anude");
    expect(goldHintWords(got)).not.toContain("adueñen");
  });

  it("shows how a word starts: its first letter, or the next one not on view", () => {
    const [h] = pickGoldHints(["anude"], [{ word: "anude", index: 0 }], 1);
    expect(h).toEqual({ word: "anude", index: 1 });
  });

  it("never gives a banned letter", () => {
    const [h] = pickGoldHints(["anude"], [], 1, [], new Set(["a"]));
    expect(h).toEqual({ word: "anude", index: 1 });
  });
});

describe("golden prizes", () => {
  it("are a share of the board's points, whatever the word's letters", () => {
    expect(boardPointsOf(["ñame", "mena"], { ñ: 8, a: 1, m: 3, e: 1, n: 1 })).toBe(19);
    expect(goldenBonus(200)).toBe(19);
    expect(goldHintBonus(200)).toBe(8);
    // (a base, so a small board's are worth it too)
    expect(goldenBonus(40)).toBe(6);
    expect(goldHintBonus(40)).toBe(2);
  });
});
