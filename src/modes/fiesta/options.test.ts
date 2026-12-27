import { describe, expect, it } from "vitest";

import easyJson from "../../data/easy.json";
import mediumJson from "../../data/medium.json";
import esFull from "../../data/es-full.json";
import kidsJson from "../../data/kids.json";
import { unpackWords } from "../../data/fullWords";
import { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import { act, advance, back, bench, control, endParty, goToGame, startParty, tick, waitingForPick, type EngineCtx } from "./engine";
import type { CompartirRound } from "./games2";
import { telepatia } from "./games6";
import type { FiestaGameId, FiestaPlayer } from "./types";
import { isWord, makesWord, seededRng, setEveryWord } from "./words";

const easy = (easyJson as { words: string[] }).words;
const medium = (mediumJson as { words: string[] }).words;
const words = { rare: medium, easy, dict: new Set([...easy, ...medium]) };
const players: FiestaPlayer[] = [
  { id: 1, name: "ANA" },
  { id: 2, name: "LEO" },
  { id: 3, name: "MAR" },
];
const ctx = (now: number, seed = 5): EngineCtx => ({ now, rng: seededRng(seed), words });

/** A party of these games, playing the round `round` of the first one */
function playing(games: FiestaGameId[], choose: "reel" | "hand" = "reel"): FiestaRunState {
  let s = startParty({ ...INITIAL_FIESTA, choose }, { list: "todos", count: 5, players }, ctx(0));
  s = { ...s, plan: games };
  s = goToGame({ ...s, choose: "reel" }, 0, ctx(0));
  s = { ...s, choose, roulette: { ...s.roulette!, pick: games[0] } };
  for (let i = 0; i < 8 && s.phase !== "play"; i++) {
    const now = i * 100_000;
    s = s.hold ? advance(s, ctx(now))! : (tick(s, ctx(Math.max(now, s.deadline + 1))) ?? s);
  }
  expect(s.phase).toBe("play");
  return s;
}
const CTX = ctx(900_000);

describe("every word", () => {
  const full = unpackWords((esFull as { packed: string }).packed);

  it("the packed list opens: sorted, 4 to 9 letters, nothing twice", () => {
    expect(full.length).toBeGreaterThan(150_000);
    expect(new Set(full).size).toBe(full.length);
    expect(full.every((w) => /^[a-zñ]{4,9}$/.test(w))).toBe(true);
    expect(full).toContain("marino");
  });

  // (asked for by the user: MARINA and MARINO weren't accepted)
  it("TELEPATÍA takes MARINA and MARINO; what doesn't exist, no", () => {
    setEveryWord(new Set([...easy, ...medium, ...(kidsJson as { words: string[] }).words, ...full]));
    const made = telepatia.create({ ...words, dict: words.dict, rng: seededRng(3), players })! as unknown as Record<string, unknown>;
    const round = { ...made, start: "MAR" } as never;
    const s = telepatia.initState!(round, players, seededRng(1));
    const last = (w: string) => (telepatia.act(round, s, 1, w, 1)!.x as { last: Record<number, { ok?: boolean; reason?: string }> }).last[1];
    for (const w of ["MARINA", "MARINO"]) expect(last(w).reason, w).toBeUndefined();
    expect(last("MARXQO").reason).toBeDefined();
    expect(isWord("MARINO")).toBe(true);
    setEveryWord(new Set());
  });

  it("with a round's letters: only the words that can be made", () => {
    setEveryWord(new Set(["marino", "marina"]));
    const round = { letters: [..."MARINOS"], valid: [] } as never;
    expect(makesWord(round, "MARINO")).toBe(true);
    expect(makesWord(round, "MARINA")).toBe(false);
    setEveryWord(new Set());
  });
});

describe("the party's options", () => {
  it("only whoever has the remote", () => {
    const s = playing(["existe", "tictac"]);
    expect(act(s, 2, { type: "endParty", save: true }, CTX)).toBeNull();
    expect(act(s, s.captain!, { type: "endParty", save: true }, CTX)!.phase).toBe("podium");
  });

  it("roulette or by hand, any time: on the roulette's screen, at once", () => {
    const s = playing(["existe", "tictac"]);
    const hand = control(s, { type: "setChoose", choose: "hand" }, CTX)!;
    expect([hand.phase, hand.choose]).toEqual(["play", "hand"]);
    expect(control(hand, { type: "setChoose", choose: "hand" }, CTX)).toBeNull();
    const wheel = goToGame({ ...s, phase: "score" }, 1, CTX);
    expect(wheel.phase).toBe("roulette");
    const grid = control(wheel, { type: "setChoose", choose: "hand" }, CTX)!;
    expect(grid.roulette?.hand).toBe(true);
    expect(waitingForPick(grid)).toBe(true);
    const again = control(grid, { type: "setChoose", choose: "reel" }, CTX)!;
    expect(again.phase).toBe("roulette");
    expect(again.roulette?.hand).toBeFalsy();
    expect(again.index).toBe(1);
  });

  it("without someone: nobody waits for them, their points stay, and they're back", () => {
    let s = playing(["existe", "tictac"]);
    s = { ...s, scores: { 1: 10, 2: 200, 3: 30 } };
    const round = s.round as { real?: boolean };
    for (const id of [1, 3]) s = act(s, id, { type: "answer", value: !!round.real }, { ...ctx(s.deadline - 1000) }) ?? s;
    expect(s.phase).toBe("play");
    const at = s.deadline - 900;
    const left = bench(s, 2, ctx(at))!;
    expect(left.deadline).toBeLessThan(at + 800);
    const without = tick(left, ctx(left.deadline + 1))!;
    expect(without.phase).toBe("result");
    expect(without.players.map((p) => p.id)).toEqual([1, 3]);
    expect(without.scores[2]).toBe(200);
    const again = back(without, [2])!;
    expect(again.players.map((p) => p.id).sort()).toEqual([1, 2, 3]);
    expect(again.bench).toEqual([]);
    expect(back(without, [9])).toBeNull();
    // (at the podium, with the points they had)
    const end = endParty(without, true, CTX)!;
    expect(end.players.map((p) => p.id).sort()).toEqual([1, 2, 3]);
  });

  it("the remote goes to someone else, and the last one can't be left out", () => {
    const s = playing(["existe", "tictac"]);
    const one = bench(s, s.captain!, CTX)!;
    expect(one.players.some((p) => p.id === one.captain)).toBe(true);
    const two = bench(one, one.captain!, CTX)!;
    expect(bench(two, two.captain!, CTX)).toBeNull();
  });

  it("COMPARTIR: someone else writes, and nothing on the board is lost", () => {
    const s = playing(["compartir", "tictac"]);
    const r = s.round as CompartirRound;
    for (const gone of [r.typist, players.find((p) => p.id !== r.typist)!.id]) {
      const after = bench(s, gone, CTX)!.round as CompartirRound;
      expect(after.typist).not.toBe(gone);
      for (const key of ["boardBy", "lettersBy"] as const) {
        const all = (by: Record<number, number[]>) => Object.values(by).flat().sort((a, b) => a - b);
        expect(all(after[key])).toEqual(all(r[key]));
        expect(after[key][gone] ?? []).toEqual([]);
      }
    }
  });

  it("EN ORDEN: their letters go to the others", () => {
    const s = playing(["enOrden", "tictac"]);
    const before = s.round as { owners: number[] };
    const after = bench(s, 2, CTX)!.round as { owners: number[] };
    expect(before.owners).toContain(2);
    expect(after.owners).not.toContain(2);
    expect(after.owners).toHaveLength(before.owners.length);
  });

  it("the end, halfway through a game: the podium without what it had given", () => {
    const s = { ...playing(["existe", "tictac"]), scores: { 1: 100, 2: 40, 3: 0 }, tally: { ...playing(["existe"]).tally, points: { 1: 60, 2: 40 } } };
    const end = endParty(s, true, CTX)!;
    expect(end.phase).toBe("podium");
    expect(end.scores).toEqual({ 1: 40, 2: 0, 3: 0 });
    expect(end.plan).toEqual([]);
    // (nothing finished: nothing to keep)
    expect(end.ended).toBe("unsaved");
    expect(endParty(end, true, CTX)).toBeNull();
  });

  it("the same game again: one more, with the rest still to come", () => {
    let s = playing(["existe", "tictac"]);
    expect(control(s, { type: "replay" }, CTX)).toBeNull();
    for (let i = 0; i < 60 && s.phase !== "score"; i++) {
      const now = 1_000_000 + i * 200_000;
      s = s.hold ? (advance(s, ctx(now)) ?? s) : (tick(s, ctx(Math.max(now, s.deadline + 1))) ?? s);
    }
    expect(s.phase).toBe("score");
    const again = control(s, { type: "replay" }, ctx(99_000_000))!;
    expect([again.phase, again.game, again.index]).toEqual(["explain", "existe", 1]);
    expect(again.plan).toEqual(["existe", "existe", "tictac"]);
    expect(again.history).toHaveLength(1);
    const kept = endParty(s, true, CTX)!;
    expect([kept.ended, kept.plan.length]).toEqual(["saved", 1]);
    expect(endParty(s, false, CTX)!.ended).toBe("unsaved");
  });
});
