import { describe, expect, it } from "vitest";

import { fiestaGameRows } from "./fiestaHistory";

const seats = [
  { seat: 0, name: "ANA", me: true },
  { seat: 1, name: "LEO" },
];

describe("who won each FIESTA game", () => {
  it("the most points, ties together, nobody without points", () => {
    const rows = fiestaGameRows(
      {
        // (the server's seats go by id, whatever the podium's order)
        ids: [20, 9],
        games: [
          { g: "existe", t: "todos", p: { 9: 300, 20: 100 } },
          { g: "pesca", t: "todos", p: { 9: 50, 20: 50 } },
          { g: "lexidle", t: "todos", p: { 9: 0, 20: 0 } },
          { g: "tictac", t: "juntos", p: { 9: 100, 20: 40 } },
        ],
      },
      seats,
    );
    expect(rows.map((r) => r.winners.map((w) => w.name))).toEqual([["ANA"], ["ANA", "LEO"], [], []]);
    expect(rows.map((r) => r.points)).toEqual([300, 50, 0, 140]);
    expect(rows[0].winners[0].me).toBe(true);
    expect(rows[3].team).toBe(true);
  });

  it("saved before the ids: from the games, unless somebody left", () => {
    const games = [{ g: "existe", t: "todos", p: { 9: 1, 20: 7 } }];
    expect(fiestaGameRows({ games }, seats)[0].winners[0].name).toBe("LEO");
    const left = [{ g: "existe", t: "todos", p: { 5: 9, 9: 1, 20: 7 } }];
    expect(fiestaGameRows({ games: left }, seats)[0].winners).toEqual([]);
    // (…nor when somebody who won it left before the end)
    expect(fiestaGameRows({ ids: [9, 20], games: left }, seats)[0].winners).toEqual([]);
    expect(fiestaGameRows(undefined, seats)).toEqual([]);
  });
});
