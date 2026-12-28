import { describe, expect, it } from "vitest";

import { LIFELINE_MS, lifelineDue, lifelineWords, pickLifeline } from "./lifeline";

describe("SALVAVIDAS", () => {
  it("only with 15 s or less left and the goal not reached", () => {
    expect(lifelineDue(LIFELINE_MS + 1, false)).toBe(false);
    expect(lifelineDue(LIFELINE_MS, false)).toBe(true);
    expect(lifelineDue(LIFELINE_MS, true)).toBe(false);
    expect(lifelineDue(0, false)).toBe(false);
  });
  it("more words on a bigger board", () => {
    expect([12, 18, 24].map(lifelineWords)).toEqual([3, 5, 6]);
  });
  it("starts the shortest words, never on a letter already shown", () => {
    const hints = pickLifeline(["camino", "mano", "cima"], [{ word: "mano", index: 0 }], 2);
    expect(hints).toEqual([
      { word: "cima", index: 0 },
      { word: "cima", index: 1 },
      { word: "mano", index: 1 },
    ]);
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
