import { beforeEach, describe, expect, it } from "vitest";

import type { FloorResult } from "./economy";
import { floorWordsOf, keepFloorWords, signOf, useFloorWordsStore } from "./floorWords";

const result = (p: Partial<FloorResult>): FloorResult => ({
  floor: 1, points: 80, timeLeft: 12, wordsFound: 9, wordsBeyondGoal: 1, perfect: false, boss: false, coins: 3, goal: 60,
  pointsFrom: { base: 80, cards: {}, extra: {} }, scoreBefore: 0, ...p,
});
const kept = (r: FloorResult, word: string) => ({
  sign: signOf(r), words: [{ word, guessed: true }], scores: { [word]: { p: 6 } }, cards: [],
});

describe("a floor's words, for its summary from the tower", () => {
  beforeEach(() => useFloorWordsStore.setState({ floors: {} }));

  it("are found by their floor, also after the event adds points to it", () => {
    const r = result({ floor: 6, scoreBefore: 400 });
    keepFloorWords(5, kept(r, "casa"));
    const later = { ...r, points: 200, pointsFrom: { ...r.pointsFrom!, extra: { alchemy: 120 } } };
    expect(floorWordsOf(useFloorWordsStore.getState().floors, 5, later)?.words[0].word).toBe("casa");
  });

  it("another run's (or another device's) are never shown", () => {
    keepFloorWords(3, kept(result({ floor: 4, scoreBefore: 300 }), "casa"));
    expect(floorWordsOf(useFloorWordsStore.getState().floors, 3, result({ floor: 4, scoreBefore: 310 }))).toBeNull();
    expect(floorWordsOf(useFloorWordsStore.getState().floors, 2, result({ floor: 3 }))).toBeNull();
  });

  it("a new run's first floor drops the last run's, and they last a reload", () => {
    keepFloorWords(1, kept(result({ floor: 2 }), "saco"));
    keepFloorWords(0, kept(result({}), "roca"));
    expect(Object.keys(useFloorWordsStore.getState().floors)).toEqual(["0"]);
    expect(JSON.parse(localStorage.getItem("woses-babel-floors")!)[0].words[0].word).toBe("roca");
  });
});
