import { describe, expect, it } from "vitest";

import { computeFiestaRounds, type FiestaGameRow } from "./fiestaRounds";

const row = (p: Partial<FiestaGameRow>): FiestaGameRow => ({
  room: 1, n: 0, g: "unica", at: "2026-12-27T20:00:00Z", language: "es", data: { t: "todos", r: [] }, ...p,
});

describe("what's put in in FIESTA's games", () => {
  const rows = [
    row({
      party: 7,
      data: { t: "todos", r: [
        { w: ["RATONES"], ok: 1, ms: 9000, p: { 1: 100, 2: 0, 3: 0 }, a: { 1: [["MARIPE", 3000, "notWord"], ["RATON", 5000]], 2: [["MARIPE", 2000, "notWord"], ["RATON", 6000, "repeat"]] }, no: [3] },
        { w: ["CAMINOS"], ok: 0, ms: 9000, p: { 1: 0, 2: 0, 3: 0 }, no: [1, 2, 3] },
      ] },
    }),
    row({ room: 2, g: "existe", data: { t: "juntos", r: [{ w: ["ZURDO"], s: "yes", ok: 0, ms: 4000, p: { 1: 0 }, a: { 1: [["no", 1000, "wrong"]] } }] } }),
    // (whatever else gets there)
    row({ g: "rara", data: {} as never }),
  ];

  it("each game, the reasons, and the words people expected to be good", () => {
    const r = computeFiestaRounds(rows);
    expect(r.games.map((g) => g.game)).toEqual(["unica", "existe"]);
    expect(r.games[0]).toMatchObject({ games: 1, rounds: 2, failed: 1, tries: 4, refused: 3, seats: 6, idle: 4, firstSec: 2, why: "notWord" });
    expect(r.total).toMatchObject({ rounds: 3, failed: 2 });
    // (a repeat isn't a word that isn't good; ¿EXISTE? has none)
    expect(r.words).toEqual([{ word: "MARIPE", why: "notWord", n: 2, people: 2, games: ["unica"], language: "es", party: 7 }]);
    expect(r.whys[0]).toEqual({ key: "notWord", n: 2 });
    expect(r.lost.map((l) => l.game)).toEqual(["unica", "existe"]);
  });

  it("only one game: the table keeps them all", () => {
    const r = computeFiestaRounds(rows, "existe");
    expect(r.games).toHaveLength(2);
    expect(r.total.rounds).toBe(1);
    expect(r.words).toEqual([]);
    expect(r.lost).toHaveLength(1);
  });
});
