import { describe, expect, it } from "vitest";

import { newRun, settleRound } from "./run";
import { arcadeWordScores, levelExtras } from "./wordScores";

const POINTS: Record<string, number> = { camino: 11, mano: 6, cima: 7, monaca: 32 };
const val = (w: string) => POINTS[w];
const from = { letters: (w: string) => (w === "monaca" ? 14 : val(w)), tiers: { camino: 1, monaca: 2 }, tile: null };

describe("each word's points", () => {
  const scores = arcadeWordScores(["camino", "mano", "monaca"], val, { camino: 1.5, monaca: 4 }, ["monaca"], from);

  it("has what multiplied it in", () => {
    expect(scores).toEqual({
      camino: { p: 17, r: [["letters", 11], ["lexio1", 6, 1.5]] },
      mano: { p: 6 },
      monaca: { p: 128, g: true, r: [["letters", 14], ["golden", 18], ["lexio2", 96, 4]] },
    });
  });

  it("tells MODO LEXIO's part from FICHA DE ORO's", () => {
    const both = arcadeWordScores(["cima"], val, { cima: 4 }, [], { ...from, tiers: { cima: 1 }, tile: "c" });
    expect(both.cima).toEqual({ p: 28, x: [0], r: [["letters", 7], ["lexio1", 7, 2], ["goldTile", 14, 2]] });
    const alone = arcadeWordScores(["cima"], val, { cima: 2 }, [], { ...from, tiers: {}, tile: "c" });
    expect(alone.cima).toEqual({ p: 14, x: [0], r: [["letters", 7], ["goldTile", 7, 2]] });
  });

  it("never takes points away without FICHA DE ORO", () => {
    // (every board has an X tile; without the rule it doubles nothing)
    const plain = arcadeWordScores(["cima", "camino"], val, { camino: 1.5 }, [], from);
    expect(plain.cima).toEqual({ p: 7 });
    expect(plain.camino.r).toEqual([["letters", 11], ["lexio1", 6, 1.5]]);
  });

  it("knows its golden hint's letter", () => {
    const hinted = arcadeWordScores(["cima"], (w) => val(w) + 4, {}, [], { ...from, goldHints: [{ word: "cima", index: 1 }] });
    expect(hinted.cima).toEqual({ p: 11, o: [1], r: [["letters", 7], ["goldHint", 4]] });
  });

  it("only paints gold the golden hint's letter, not FICHA DE ORO's", () => {
    const both = arcadeWordScores(["cima", "camino"], (w) => val(w) + (w === "cima" ? 4 : 0), { cima: 2, camino: 2 }, [], {
      ...from,
      tiers: {},
      tile: "c",
      goldHints: [{ word: "cima", index: 1 }],
    });
    expect([both.cima.o, both.cima.x]).toEqual([[1], [0]]);
    expect([both.camino.o, both.camino.x]).toEqual([undefined, [0]]);
  });

  it("adds up, with the rest, to what the level gave", () => {
    const letters = 11 + 6 + 32;
    const words = Object.values(scores).reduce((n, s) => n + s.p, 0);
    const { outcome } = settleRound(newRun(), {
      level: 3,
      letterPoints: letters,
      lexioExtra: words - letters,
      mechanics: 2,
      secondsLeft: 20,
      completionPct: 100,
      passed: true,
      isPerfect: true,
      gameTime: 60,
      wordScores: scores,
    });
    expect(outcome.wordScores).toBe(scores);
    expect(outcome.points.letters).toBe(words);
    expect(words + levelExtras(outcome).reduce((n, x) => n + x.value, 0)).toBe(outcome.points.total);
  });
});
