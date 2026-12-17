import { describe, expect, it } from "vitest";

import { computeRoundInsights, median, NO_TAGS, type InsightRow } from "./roundInsights";

const row = (who: string, r: InsightRow["r"], mode = "arcade", diff = "easy"): InsightRow => ({ mode, diff, who, r });

describe("round insights", () => {
  it("median", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("words: time, place and found with no letter showing", () => {
    const res = computeRoundInsights(
      [
        row("a", { w: "babeas", f: ["besa", "baba"], n: 12, t: [2_000, 5_000], h: { baba: [0, 1] } }),
        row("b", { w: "babeas", f: ["baba", "besa"], n: 12, t: [1_000, 9_000], h: { besa: [10_000, 1] } }),
        // (a word with no time doesn't count, nor moves the places)
        row("b", { w: "sabe", f: ["vaso", "besa"], n: 5, t: [null, 4_000] }),
      ],
      2,
    );
    const besa = res.words.find((w) => w.word === "besa")!;
    expect(besa).toEqual({ word: "besa", found: 3, players: 2, medianSec: 4, medianRank: 1, noHint: 1 });
    const baba = res.words.find((w) => w.word === "baba")!;
    expect(baba.medianSec).toBe(3);
    expect(baba.noHint).toBe(0.5);
    expect(res.words.some((w) => w.word === "vaso")).toBe(false);
    expect(res.players).toBe(2);
  });

  it("boards, misses and challenges", () => {
    const res = computeRoundInsights([
      row("a", { w: "babeas", f: ["besa", "baba"], n: 4, t: [2_000, 3_000], x: ["zzzz", "babas"], e: 30_000, p: 10, m: ["dark"] }),
      row("b", { w: "babeas", f: ["besa", "baba", "base", "basa"], n: 4, t: [6_000, 7_000, 8_000, 9_000], x: ["babas"], e: 20_000, p: 30 }),
    ]);
    const board = res.boards[0];
    expect(board).toMatchObject({ word: "babeas", rounds: 2, players: 2, foundPct: 0.75, perfect: 0.5, firstSec: 4, endSec: 25, misses: 1.5 });
    expect(res.misses[0]).toEqual({ word: "babas", rounds: 2, players: 2, boards: ["babeas"] });
    expect(res.tags.find((t) => t.tag === "dark")).toMatchObject({ rounds: 1, foundPct: 0.5, points: 10 });
    expect(res.tags.find((t) => t.tag === NO_TAGS)).toMatchObject({ rounds: 1, foundPct: 1, perfect: 1, points: 30 });
  });

  it("MODO LEXIO: how often, when, how high, what it adds and words a minute in it", () => {
    const res = computeRoundInsights([
      // It came at 10 s, went up at 15 s, the round ended at 30 s (a step
      // planned past the end counts up to it)
      row("a", {
        w: "babeas",
        f: ["besa", "baba", "base", "basa"],
        n: 12,
        t: [5_000, 12_000, 14_000, 20_000],
        e: 30_000,
        p: 40,
        l: { s: [[10_000, 15_000, 1], [15_000, 40_000, 2]], fill: 0, pts: 10 },
      }),
      row("b", { w: "sabe", f: ["sabe"], n: 5, t: [3_000], e: 60_000, l: { s: [], fill: 0.4 } }),
    ]);
    const l = res.lexio[0];
    expect(l).toMatchObject({ rounds: 2, reached: 0.5, firstSec: 10, steps: 2, super: 1, hyper: 0, missFill: 0.4, pointsShare: 0.25 });
    // In: 3 words in 20 s; out: 1 word in 10 s
    expect(l.wpmIn).toBeCloseTo(9);
    expect(l.wpmOut).toBeCloseTo(6);
  });
});
