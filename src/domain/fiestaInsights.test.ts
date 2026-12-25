import { describe, expect, it } from "vitest";

import { computeFiesta, type FiestaPartyRow } from "./fiestaInsights";

const row = (p: Partial<FiestaPartyRow>): FiestaPartyRow => ({
  id: 1, at: "2026-12-20T20:00:00Z", language: "es", state: "finished", players: 2, ...p,
});

describe("what the FIESTA parties say", () => {
  const rows = [
    row({
      id: 1, ms: 600_000,
      fiesta: {
        v: 2, list: "mezcla", choose: "reel", count: 5, emojis: 7, off: ["pesca"],
        games: [
          { g: "existe", t: "todos", p: { 1: 100, 2: 0 }, hits: { 1: 4 }, miss: { 2: 1 }, fast: { 1: 2000 }, ms: [5000, 30000, 0] },
          { g: "existe", t: "todos", p: { 1: 50, 2: 50 }, ms: [3000, 40000, 9000], mod: "doble" },
          { g: "memoriza", t: "juntos", p: { 1: 30, 2: 30 }, lv: "half" },
        ],
      },
    }),
    // (left in its second game)
    row({ id: 2, state: "abandoned", players: 4, fiesta: { v: 2, list: "todos", at: { n: 1, g: "pesca", screen: "explain" }, games: [{ g: "existe", t: "todos", p: { 1: 10 } }] } }),
    // (an old one, and one with nothing)
    row({ id: 3, fiesta: { list: "mezcla", games: [{ g: "pesca", t: "todos", p: { 5: 1 } }] } }),
    row({ id: 4, players: 3 }),
  ];
  const r = computeFiesta(rows);

  it("the parties", () => {
    expect([r.parties, r.finished, r.left, r.detailed]).toEqual([4, 3, 1, 2]);
    expect(r.medianMs).toBe(600_000);
    expect(r.lists).toEqual([{ key: "mezcla", n: 2 }, { key: "todos", n: 1 }]);
    expect(r.players.map((p) => p.key)).toEqual(["2", "3", "4"]);
    expect(r.leftAfter).toEqual([{ key: "1", n: 1 }]);
    expect(r.leftIn).toEqual([{ key: "pesca", n: 1 }]);
    expect(r.mods).toEqual([{ key: "doble", n: 1 }]);
    expect(r.avgGames).toBeCloseTo(5 / 3);
  });

  it("each game", () => {
    const existe = r.games.find((g) => g.game === "existe")!;
    expect(existe).toMatchObject({ played: 3, parties: 2, playSec: 35, rulesSec: 4, practised: 1, timed: 2, hits: 4, misses: 1, zero: 1, seats: 5, firstSec: 2 });
    expect(existe.avgPoints).toBe(42);
    expect(r.games.find((g) => g.game === "memoriza")).toMatchObject({ together: 1, half: 1, playSec: null });
    // (turned down once, played once in the old one)
    expect(r.games.find((g) => g.game === "pesca")).toMatchObject({ played: 1, off: 1 });
  });

  it("nothing at all", () => {
    expect(computeFiesta([])).toMatchObject({ parties: 0, avgPlayers: null, avgGames: null, medianMs: null, games: [] });
  });
});
