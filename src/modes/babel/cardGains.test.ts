import { describe, expect, it } from "vitest";

import { addGains, cardGains, floorCoinsByCard, nothingLabel } from "./cardGains";
import { computeEffects, type OwnedCard } from "./cards";
import { computeScore, floorCoinsParts, type FloorResult } from "./economy";

const card = (id: string, since = 0, extra: Partial<OwnedCard> = {}): OwnedCard => ({ id, upgraded: false, since, ...extra });
const floor = (n: number, extra: Partial<FloorResult> = {}): FloorResult => ({
  floor: n,
  points: 100,
  timeLeft: 0,
  wordsFound: 10,
  wordsBeyondGoal: 0,
  perfect: false,
  boss: false,
  coins: 0,
  passed: true,
  pactMultiplier: 1,
  ...extra,
});

describe("cardGains: the points the score would lose without a card", () => {
  it("a card's own points, with the floor's multiplier", () => {
    const cards = [card("tamer"), card("shorties")];
    const floors = [floor(1, { points: 150, pointsFrom: { base: 100, cards: { shorties: 20 }, extra: { tamer: 30 } } })];
    const score = computeScore(floors, 0, computeEffects(cards), 1);
    const without = computeScore([{ ...floors[0], points: 120 }], 0, computeEffects(cards), 1);
    expect(cardGains(cards, floors, score).tamer.points).toBeCloseTo(score.total - without.total, -1);
    expect(cardGains(cards, floors, score).shorties.points).toBe(21);
  });

  it("a pact: its part of the multiplier, only on the floors it was there for", () => {
    const cards = [card("static", 1)];
    const add = computeEffects(cards).scoreMultiplier - 1;
    const floors = [floor(1), floor(2, { pactMultiplier: 1 + add })];
    const score = computeScore(floors, 0, computeEffects(cards), 1);
    // (floor 2: 100 points and 20 for climbing)
    expect(cardGains(cards, floors, score).static.points).toBe(Math.round(add * 120));
  });

  it("a pact that takes more than it gives is negative", () => {
    const cards = [card("cold", 0)];
    const add = computeEffects(cards).scoreMultiplier - 1;
    const floors = [floor(1, { points: 20, pactMultiplier: 1 + add, pointsFrom: { base: 100, cards: {}, extra: { cold: -80 } } })];
    expect(cardGains(cards, floors, { coins: 0, noErrors: false }).cold.points).toBeLessThan(0);
  });

  it("seconds and coins, floor by floor, with the ones a card gives when taken", () => {
    const cards = [card("hourglass"), card("mortgage", 1)];
    const floors = [floor(1, { secondsBy: { hourglass: 12 } }), floor(2, { secondsBy: { hourglass: 9 }, coinsBy: { mortgage: 1 } })];
    const g = cardGains(cards, floors, { coins: 0, noErrors: false });
    expect(g.hourglass.seconds).toBe(21);
    expect(g.mortgage.coins).toBe(26);
  });

  it("a run saved before seconds and coins were kept still works", () => {
    const old = floor(1);
    delete old.pactMultiplier;
    expect(cardGains([card("glass")], [old], { coins: 0, noErrors: false }).glass.points).toBeGreaterThan(0);
  });

  it("a card that gives time says when it isn't known how much", () => {
    // (Crono LEXIO in a game from before they were kept: "NO DA PUNTOS")
    expect(nothingLabel("lexioClock", [floor(1)])).toBe("unknown.both");
    expect(nothingLabel("lexioClock", [floor(1, { secondsBy: {}, coinsBy: {} })])).toBe("nothing");
    expect(nothingLabel("shield", [floor(1)])).toBe("none");
  });

  it("a floor's coins, each with its card, Codicia's share too", () => {
    const cards = [card("tamer", 0, { upgraded: true }), card("greed")];
    const e = computeEffects(cards);
    const parts = floorCoinsParts({ timeLeft: 0, wordsFound: 10, wordsBeyondGoal: 0, perfect: false, challenges: 2 }, e);
    const by = floorCoinsByCard(parts, cards);
    expect(by.tamer).toBe(4);
    expect(by.greed).toBe(parts.total - 5);
    expect(addGains({ a: 1 }, { a: -1, b: 2 })).toEqual({ b: 2 });
  });
});
