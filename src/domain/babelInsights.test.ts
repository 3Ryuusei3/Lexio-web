import { describe, expect, it } from "vitest";

import { CARD_FAMILIES, CARDS, PLAY_FAMILIES } from "../modes/babel/cards";
import { computeBabelInsights, type BabelRunRow } from "./babelInsights";
import { computeExits } from "./exitInsights";

// Three real cards of one family (the family counts need real ids)
const family = PLAY_FAMILIES[0];
const [a, b, c] = CARDS.filter((x) => (CARD_FAMILIES[x.id] ?? []).includes(family)).map((x) => x.id);
const other = CARDS.find((x) => !(CARD_FAMILIES[x.id] ?? []).includes(family))!.id;

const run = (patch: Partial<BabelRunRow>): BabelRunRow => ({
  ended: "finished", diff: "easy", players: "single", won: false, level: 5, score: 100, ms: 1000,
  boss: null, cards: [], log: [], floors: [], ...patch,
});

describe("BABEL insights", () => {
  it("cards: offered, picked, in the shop, in the hand and how runs with them end", () => {
    const res = computeBabelInsights([
      run({
        won: true,
        level: 10,
        boss: "blackout",
        cards: [{ id: a }, { id: b, upgraded: true }, { id: c }],
        floors: [{ floor: 4, elite: true, passed: true }, { floor: 10, boss: true }],
        log: [
          { type: "pick", floor: 1, id: a, offered: [a, other] },
          { type: "shop", floor: 3, offered: [`card:${b}`, "jackpot", "chest"], prices: [10, 7, 9] },
          { type: "buy", floor: 3, item: "card", id: b, price: 10 },
          { type: "reroll", floor: 3, price: 3, offered: ["jackpot"], prices: [7] },
          { type: "buy", floor: 3, item: "jackpot", price: 7, got: 12 },
          { type: "event", floor: 3, item: "elite" },
          { type: "event", floor: 6, item: "push", offered: ["push", "alchemy", "bonus"] },
          { type: "plan", floor: 7, id: "fate", got: "dark+fake" },
          { type: "reroll", floor: 8, price: 0 },
          { type: "pick", floor: 8, offered: [c] },
        ],
      }),
      run({
        ended: "abandoned",
        level: 3,
        cards: [a, `${other}+`],
        exit: { screen: "shop", phase: "shop" },
        log: [
          { type: "pick", floor: 1, id: other, offered: [a, other] },
          { type: "buy", floor: 3, item: "chest", price: 9, got: "" },
          { type: "event", floor: 3, item: "normal" },
        ],
      }),
    ]);
    expect(res).toMatchObject({ runs: 2, finished: 1, abandoned: 1, wins: 1, avgLevel: 6.5 });
    expect(res.cards.find((x) => x.id === a)).toMatchObject({ offered: 2, picked: 1, runs: 2, wins: 1, avgLevel: 6.5 });
    expect(res.cards.find((x) => x.id === b)).toMatchObject({ shopOffered: 1, bought: 1, runs: 1 });
    expect(res.cards.find((x) => x.id === other)).toMatchObject({ offered: 2, picked: 1, runs: 1 });
    expect(res.families.find((f) => f.family === family)).toMatchObject({ led: 1, wins: 1, avgLevel: 10 });
    expect(res.choices).toEqual({ all: 3, none: 1 });
    expect(res.paths).toEqual([{ floor: 4, elite: 1, normal: 1, played: 1, passed: 1 }]);
    expect(res.shop.find((s) => s.key === "jackpot")).toMatchObject({ offered: 2, chosen: 1, spent: 7 });
    expect(res.rerolls).toEqual({ shop: 1, shopCoins: 3, choice: 1 });
    expect(res.jackpot).toMatchObject({ plays: 1, paid: 7, won: 12 });
    expect(res.jackpot.spread[12]).toBe(1);
    expect(res.chest).toEqual({ opens: 1, empty: 1, cards: {} });
    expect(res.events.find((e) => e.key === "push")).toEqual({ key: "push", offered: 1, chosen: 1 });
    expect(res.bosses).toEqual([{ boss: "blackout", reached: 1, beaten: 1 }]);
    expect(res.plans).toEqual([{ card: "fate", pick: "dark+fake", times: 1 }]);
    expect(res.ends).toEqual([
      { floor: 3, lost: 0, won: 0, left: 1 },
      { floor: 10, lost: 0, won: 1, left: 0 },
    ]);
    expect(res.leftAt).toEqual({ shop: 1 });
  });
});

describe("where games are left", () => {
  it("by mode, screen and level; screens between rounds; hidden page", () => {
    const res = computeExits([
      { mode: "arcade", diff: "easy", state: "abandoned", level: 4, rounds: 3, ms: 100_000,
        info: { hiddenMs: 10_000, screens: { lobby: [3, 30_000] }, exit: { screen: "game", level: 4, roundMs: 20_000 } } },
      { mode: "arcade", diff: "easy", state: "abandoned", level: 2, rounds: 1, ms: 50_000,
        info: { screens: { lobby: [1, 2_000] }, exit: { screen: "lobby", level: 2 } } },
      { mode: "arcade", diff: "easy", state: "finished", level: 9, rounds: 8, ms: 400_000, info: { exit: { screen: "game", level: 9 } } },
      { mode: "babel", diff: "easy", state: "playing", level: 3, rounds: 3, ms: 90_000, info: { exit: { screen: "saved", level: 3 } } },
    ]);
    expect(res.modes.find((m) => m.mode === "arcade")).toMatchObject({
      games: 3, finished: 1, left: 2, saved: 0, leftInRound: 1, leftRoundSec: 20, hiddenGames: 1, hiddenShare: 0.1,
    });
    expect(res.modes.find((m) => m.mode === "babel")).toMatchObject({ games: 1, saved: 1 });
    expect(res.exits).toEqual(
      expect.arrayContaining([
        { mode: "arcade", screen: "game", games: 1 },
        { mode: "arcade", screen: "lobby", games: 1 },
      ]),
    );
    expect(res.levels).toEqual(expect.arrayContaining([{ mode: "arcade", level: 4, games: 1 }]));
    expect(res.screens).toEqual([{ mode: "arcade", screen: "lobby", visits: 4, avgSec: 8 }]);
  });
});
