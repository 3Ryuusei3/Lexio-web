import { describe, expect, it } from "vitest";

import { LIFELINE_MS, lifelineDue, lifelineWords, pickLifeline } from "./lifeline";

describe("SALVAVIDAS", () => {
  it("only with 12 s or less left and the goal not reached", () => {
    expect(lifelineDue(LIFELINE_MS + 1, false)).toBe(false);
    expect(lifelineDue(LIFELINE_MS, false)).toBe(true);
    expect(lifelineDue(LIFELINE_MS, true)).toBe(false);
    expect(lifelineDue(0, false)).toBe(false);
  });
  it("more words on a bigger board", () => {
    expect([12, 18, 24].map(lifelineWords)).toEqual([3, 5, 6]);
  });
  it("one letter a word: the ones not started first, the shortest before", () => {
    const shown = [{ word: "mano", index: 0 }];
    expect(pickLifeline(["camino", "mano", "cima"], shown, 2)).toEqual([
      { word: "cima", index: 0 },
      { word: "camino", index: 0 },
    ]);
    expect(pickLifeline(["camino", "mano", "cima"], shown, 3)[2]).toEqual({ word: "mano", index: 1 });
  });
  it("goes on with the next letter when the words are started already", () => {
    const started = ["mano", "cima"].flatMap((word) => [0, 1].map((index) => ({ word, index })));
    const hints = pickLifeline(["mano", "cima"], started, 3);
    expect(hints.map((h) => h.index)).toEqual([2, 2]);
    expect(new Set(hints.map((h) => h.word)).size).toBe(2);
  });
  it("never shows a secret letter", () => {
    expect(pickLifeline(["mano"], [], 3, new Set(["m"]))).toEqual([{ word: "mano", index: 1 }]);
  });
});
