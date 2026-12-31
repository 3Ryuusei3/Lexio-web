import { describe, expect, it } from "vitest";

import { leaderOf } from "./roomLeader";

const players = [
  { id: 1, name: "Alba", role: "host" as const },
  { id: 2, name: "Marta", role: "player" as const },
  { id: 3, name: "Javi", role: "player" as const },
];
const all = () => true;

describe("who leads a room", () => {
  it("is the host until somebody is picked", () => {
    expect(leaderOf(null, players, all, 1)).toBe(1);
    expect(leaderOf({ id: 3, name: "Javi" }, players, all, 1)).toBe(3);
  });

  it("goes back to the host while the one picked is offline, or gone", () => {
    const picked = { id: 3, name: "Javi" };
    expect(leaderOf(picked, players, (p) => p.id !== 3, 1)).toBe(1);
    expect(leaderOf(picked, players.slice(0, 2), all, 1)).toBe(1);
  });

  it("follows them to the group's next room, where their id is another", () => {
    const next = [{ id: 10, name: "Alba", role: "host" as const }, { id: 11, name: "Javi", role: "player" as const }];
    expect(leaderOf({ id: 3, name: "Javi" }, next, all, 10)).toBe(11);
  });

  it("can be given back to the host", () => {
    expect(leaderOf({ id: 1, name: "Alba" }, players, all, 1)).toBe(1);
  });
});
