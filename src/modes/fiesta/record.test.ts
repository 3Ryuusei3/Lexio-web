import { describe, expect, it } from "vitest";

import { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import { fiestaRecord, startTrack, stepTrack } from "./record";
import type { FiestaGameId, PlayedGame } from "./types";

const played = (game: FiestaGameId, ids: number[]): PlayedGame => {
  const each = (n: number) => Object.fromEntries(ids.map((id) => [id, n]));
  return {
    game, team: "todos", rounds: 5, roundsOk: 4, bonus: 0,
    points: each(1234.6), hits: each(3), misses: each(0), fastMs: each(1500.4),
    parts: { base: 100.2, speed: 20, extra: 5 }, best: null, mod: null,
  };
};

describe("what a FIESTA leaves in the history", () => {
  it("each game's time on the rules, playing and practising, and the ones turned down", () => {
    let s: FiestaRunState = { ...INITIAL_FIESTA, track: startTrack(0), phase: "roulette" };
    let now = 0;
    const go = (ms: number, p: Partial<FiestaRunState>) => {
      now += ms;
      const next = { ...s, ...p };
      s = { ...next, track: stepTrack(s, next, now) };
    };
    go(1000, { phase: "explain", game: "pesca" });
    go(500, { phase: "roulette", game: null });
    go(1000, { phase: "explain", game: "existe" });
    go(4000, { phase: "play", practice: true });
    go(3000, { phase: "explain", practice: false });
    go(2000, { phase: "order" });
    go(1000, { phase: "play" });
    go(9000, { phase: "result" });
    go(2000, { phase: "score", history: [played("existe", [1])] });
    go(5000, { phase: "roulette", game: null });
    expect(s.track!.games).toEqual([[6000, 12000, 3000]]);
    expect(s.track!.off).toEqual(["pesca"]);
    expect(s.track!.ms).toBe(28500);
    const r = fiestaRecord(s);
    expect(r.at).toEqual({ n: 1, screen: "roulette" });
    expect(r.games![0]).toMatchObject({ g: "existe", p: { 1: 1235 }, hits: { 1: 3 }, fast: { 1: 1500 }, ms: [6000, 12000, 3000] });
    // (nobody missed: not there at all)
    expect(r.games![0].miss).toBeUndefined();
    expect(fiestaRecord({ ...s, phase: "podium" }).at).toBeUndefined();
  });

  it("the biggest party fits in what the server keeps", () => {
    const ids = Array.from({ length: 12 }, (_, i) => 1_234_567 + i);
    const history = Array.from({ length: 60 }, () => ({ ...played("intrusa", ids), misses: Object.fromEntries(ids.map((id) => [id, 12])) }));
    const r = fiestaRecord({ ...INITIAL_FIESTA, track: startTrack(0), players: ids.map((id) => ({ id, name: "X" })), history });
    expect(JSON.stringify(r).length).toBeLessThan(32_000);
    expect(r.games).toHaveLength(60);
    expect(r.games![0].p[ids[0]]).toBe(1235);
  });
});
