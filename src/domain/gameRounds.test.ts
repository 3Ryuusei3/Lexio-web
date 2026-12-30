import { describe, expect, it } from "vitest";

import { babelFloorPoints, babelOf, reachedRound, roundPoints, roundScores, roundWords, stepRound, type AnyRound } from "./gameRounds";

const solo: AnyRound = { w: "casa", f: ["saca", "asca"], n: 5, p: 40 };
const room: AnyRound = { w: "casa", p: { "1": ["saca"], "2": ["saca", "asca"] }, s: 70 };
const versus: AnyRound = { w: "casa", g: 3, p: { "1": ["saca"] }, es: { "1": 900 }, ps: { "1": 30 } };

describe("a saved game's rounds", () => {
  it("each word's points, and the round says at least their sum", () => {
    const round = { w: "camino", f: ["mina", "camino"], n: 12, p: 20, q: [6, 84], y: ["camino"] } as AnyRound;
    expect(roundScores(round)).toEqual({ mina: { p: 6 }, camino: { p: 84, g: true } });
    expect(roundPoints(round)).toBe(90);
    // Older rounds kept none, nor do the ones cut short
    expect(roundScores({ w: "camino", f: ["mina"], n: 12, p: 6 } as AnyRound)).toBeUndefined();
    expect(roundScores({ ...round, q: [6] } as AnyRound)).toBeUndefined();
  });

  it("solo: the player's words, of the board's", () => {
    expect(roundWords(solo)).toEqual({ mine: ["saca", "asca"], others: [], all: 2, total: 5 });
    expect(roundPoints(solo)).toBe(40);
  });
  it("a room: a word both found is the seat's, and counts once", () => {
    expect(roundWords(room, 1)).toMatchObject({ mine: ["saca"], others: ["asca"], all: 2 });
    expect(roundWords(room)).toMatchObject({ mine: [], others: ["saca", "asca"], all: 2 });
    expect(roundPoints(room, 1)).toBe(70);
  });
  it("VERSUS: only the levels the seat reached", () => {
    expect(reachedRound(versus, 1)).toBe(true);
    expect(reachedRound(versus, 2)).toBe(false);
    expect(roundPoints(versus, 1)).toBe(30);
  });
  it("goes to the next board, over the rounds without one", () => {
    const rounds = [solo, { w: "", f: [] } as AnyRound, versus, room];
    expect(stepRound(rounds, 0, 1, 2)).toBe(3);
    expect(stepRound(rounds, 0, 1, 1)).toBe(2);
    expect(stepRound(rounds, 0, -1)).toBeNull();
  });
  it("BABEL: broken or missing details are no floors", () => {
    expect(babelOf(undefined)).toEqual({ cards: [], floors: [] });
    expect(babelOf({ cards: [null], floors: [{}] })).toEqual({ cards: [], floors: [] });
    expect(babelFloorPoints([], [])).toEqual([]);
  });
});
