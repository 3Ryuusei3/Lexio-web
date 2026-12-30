import { describe, expect, it } from "vitest";

import type { WordScores } from "../types/WordScore";
import { reasonTotals, wordScore } from "./wordReasons";

const scores: WordScores = {
  mano: wordScore(6, [["letters", 6]]),
  camino: wordScore(28, [["letters", 11], ["golden", 3], ["lexio1", 14, 2]], true),
  cima: wordScore(0, [["letters", 7], ["cold", -7]]),
};

describe("why a word gave its points", () => {
  it("keeps nothing for a word of letters alone", () => {
    expect(scores.mano).toEqual({ p: 6 });
  });

  it("adds up to its points, rounding on the letters", () => {
    expect(wordScore(20, [["letters", 13.4], ["tamer", 7]])).toEqual({ p: 20, r: [["letters", 13], ["tamer", 7]] });
  });

  it("keeps where its gold letters are, unless all of it is golden", () => {
    expect(wordScore(9, [["letters", 6], ["goldHint", 3]], false, [0]).o).toEqual([0]);
    expect(wordScore(9, [["letters", 6], ["golden", 3]], true, [0]).o).toBeUndefined();
  });

  it("is told for the whole round, and it all adds up", () => {
    const { adds, takes } = reasonTotals(scores);
    expect(adds.map((t) => [t.id, t.points])).toEqual([["letters", 24], ["lexio1", 14], ["golden", 3]]);
    expect(takes).toEqual([{ id: "cold", points: -7, words: [{ word: "cima", points: -7 }] }]);
    const sum = [...adds, ...takes].reduce((n, t) => n + t.points, 0);
    expect(sum).toBe(Object.values(scores).reduce((n, s) => n + s.p, 0));
  });
});
