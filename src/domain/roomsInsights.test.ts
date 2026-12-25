import { describe, expect, it } from "vitest";
import { computeRooms, type RoomRows } from "./roomsInsights";

const rows: RoomRows = {
  played: [
    { id: 1, mode: "babel", state: "finished", players: 4, ms: 60_000, room: { wait: 20_000, guests: 3, late: 1, left: 0, end: "finished" } },
    { id: 2, mode: "babel", state: "abandoned", players: 2, ms: 20_000, room: { wait: 40_000, guests: 2, late: 0, left: 1, end: "host", at: "lobby" } },
    // (from before it was kept)
    { id: 3, mode: "infinite", state: "finished", players: 3 },
  ],
  unstarted: [
    { mode: "babel", guests: 0, ms: 5000, how: "host" },
    { mode: "sprint", guests: 2, ms: 90_000, how: "idle" },
  ],
};

describe("computeRooms", () => {
  it("counts rooms made, started and finished, also the old ones", () => {
    const { total, modes, players, alone, waiting } = computeRooms(rows);
    expect(total).toMatchObject({ made: 5, started: 3, finished: 2, avgPlayers: 3, known: 2, withLate: 1, withLeft: 1 });
    expect(modes.find((m) => m.mode === "sprint")).toMatchObject({ made: 1, started: 0, avgPlayers: null, medianMs: null, medianWait: null });
    expect(players.map((p) => p.key)).toEqual(["2", "3", "4"]);
    expect([alone, waiting]).toEqual([1, 1]);
  });

  it("only one mode, with how and where they ended", () => {
    const { total, ends, at } = computeRooms(rows, "babel");
    expect(total).toMatchObject({ made: 3, started: 2, medianMs: 40_000, medianWait: 30_000 });
    expect(ends).toEqual([{ key: "finished", n: 1 }, { key: "host", n: 1 }]);
    expect(at).toEqual([{ key: "lobby", n: 1 }]);
  });
});
