import { describe, expect, it } from "vitest";

import { addGains, cardGains, cardRows, floorBars, floorCoinsByCard, isUnplayed, nothingLabel, type RunCards } from "./cardGains";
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

describe("the list of cards and each one's floors", () => {
  const run = (extra: Partial<RunCards> = {}): RunCards => ({
    cards: [card("hourglass", 1), card("static", 2), card("shorties", 2)],
    events: [{ id: "push", floor: 7, tier: 2, used: false }],
    floors: [
      floor(1),
      floor(2, { secondsBy: { hourglass: 12 } }),
      floor(3, { pactMultiplier: 1.5, pointsFrom: { base: 100, cards: { shorties: 1 }, extra: {} } }),
    ],
    score: { coins: 0, noErrors: false },
    total: 1000,
    ...extra,
  });

  it("by points, the most first; by floor, in the order they were taken", () => {
    expect(cardRows(run(), "points").map((r) => r.id)).toEqual(["static", "shorties", "hourglass", "push"]);
    const byFloor = cardRows(run(), "floor");
    expect(byFloor.map((r) => [r.id, r.floor])).toEqual([["hourglass", 1], ["static", 2], ["shorties", 2], ["push", 6]]);
  });

  it("a card's floors add up to what it gave", () => {
    for (const r of cardRows(run(), "points")) {
      const sum = r.gain.floors.reduce((n, g) => n + g.points, 0);
      expect(Math.abs(sum - r.gain.points)).toBeLessThanOrEqual(r.gain.floors.length);
    }
  });

  it("draws points, or seconds if it gives none; nothing given, nothing to draw", () => {
    const rows = Object.fromEntries(cardRows(run(), "floor").map((r) => [r.id, r]));
    const bars = floorBars(rows.static, run())!;
    expect(bars.of).toBe("points");
    expect(bars.bars.map((b) => b.state).slice(0, 4)).toEqual(["before", "before", "played", "ahead"]);
    expect(floorBars(rows.hourglass, run())!.of).toBe("seconds");
    expect(floorBars(rows.push, run())).toBeNull();
  });

  it("the event's extra floor has its own bar", () => {
    const floors = [floor(6), floor(6, { bonus: true }), floor(7)].map((f) => ({ ...f, secondsBy: { hourglass: 5 } }));
    const r = cardRows(run({ floors }), "floor")[0];
    expect(floorBars(r, run({ floors }))!.bars.filter((b) => b.value).map((b) => b.key)).toEqual(["6", "6+", "7"]);
  });

  it("just taken: it hasn't had its turn yet", () => {
    expect(isUnplayed({ floor: 3 }, run().floors)).toBe(true);
    expect(isUnplayed({ floor: 2 }, run().floors)).toBe(false);
  });

  it("a crown from each elite floor: both floors, and on the ones between, only the first", () => {
    const crowns = (extra: Partial<OwnedCard>) => [{ ...card("relicCrown", 4), count: 2, spent: 0, ...extra }];
    const floors = [floor(4), floor(5, { pactMultiplier: 1.25 }), floor(9, { pactMultiplier: 1.5 })];
    // (a run from before `taken`, one from now)
    for (const cards of [crowns({}), crowns({ taken: [4, 8] })]) {
      const [r] = cardRows(run({ cards, events: [], floors }), "floor");
      expect(r.taken).toEqual([4, 8]);
      // (100 points and 10 per floor for climbing: ×0,25 of 150, ×0,5 of 190)
      expect(r.gain.floors.map((g) => g.points)).toEqual([0, 38, 95]);
    }
  });
});
