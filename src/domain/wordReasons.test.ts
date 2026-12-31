import { describe, expect, it } from "vitest";

import type { WordScores } from "../types/WordScore";
import { plainWordScores, reasonTotals, withReason, wordScore } from "./wordReasons";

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

  it("takes what comes later (Rebobinar), once in its reasons", () => {
    const once = withReason(scores.mano, "rewind", 6);
    expect(once).toEqual({ p: 12, r: [["letters", 6], ["rewind", 6]] });
    expect(withReason(once, "rewind", 3)).toEqual({ p: 15, r: [["letters", 6], ["rewind", 9]] });
  });

  it("keeps where its gold letters are, unless all of it is golden", () => {
    expect(wordScore(9, [["letters", 6], ["goldHint", 3]], false, [0]).o).toEqual([0]);
    expect(wordScore(9, [["letters", 6], ["golden", 3]], true, [0]).o).toBeUndefined();
  });

  it("CLÁSICO and the daily: the found words' letters, and the golden prizes", () => {
    const points = { m: 3, a: 1, n: 1, o: 1 };
    const out = plainWordScores(
      [
        { word: "mano", guessed: true },
        { word: "mono", guessed: false, golden: true, bonus: 9 },
        { word: "amo", guessed: true, golden: true, bonus: 9 },
        { word: "nana", guessed: true, bonus: 4, goldHintAt: [0] },
      ],
      points,
    );
    expect(out).toEqual({
      mano: { p: 6 },
      amo: { p: 14, g: true, r: [["letters", 5], ["golden", 9]] },
      nana: { p: 8, o: [0], r: [["letters", 4], ["goldHint", 4]] },
    });
  });

  it("is told for the whole round, and it all adds up", () => {
    const { adds, takes } = reasonTotals(scores);
    expect(adds.map((t) => [t.id, t.points])).toEqual([["letters", 24], ["lexio1", 14], ["golden", 3]]);
    expect(takes).toEqual([{ id: "cold", points: -7, words: [{ word: "cima", points: -7 }] }]);
    const sum = [...adds, ...takes].reduce((n, t) => n + t.points, 0);
    expect(sum).toBe(Object.values(scores).reduce((n, s) => n + s.p, 0));
  });

  it("goes letters, MODO, SÚPER and HIPER LEXIO, then the rest by size", () => {
    const { adds } = reasonTotals({
      a: wordScore(100, [["golden", 50], ["lexio3", 40]]),
      b: wordScore(40, [["anagram", 5], ["lexio1", 2]]),
      c: wordScore(40, [["lexio2", 20]]),
    });
    expect(adds.map((t) => t.id)).toEqual(["letters", "lexio1", "lexio2", "lexio3", "golden", "anagram"]);
  });
});
