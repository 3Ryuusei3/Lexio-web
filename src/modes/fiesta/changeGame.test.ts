import { describe, expect, it } from "vitest";

import easyJson from "../../data/easy.json";
import mediumJson from "../../data/medium.json";
import { keepsKeyboard, typesIn } from "../../components/fiesta/WordEntry";
import { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import { GAME_INFO } from "./catalog";
import { act, advance, canChangeGame, changeGame, chooseGame, goToGame, practice, startParty, tick, type EngineCtx } from "./engine";
import { gamesFor } from "./plan";
import { ALL_GAMES, type FiestaGameId, type FiestaPlayer } from "./types";
import { seededRng } from "./words";

const easy = (easyJson as { words: string[] }).words;
const medium = (mediumJson as { words: string[] }).words;
const words = { rare: medium, easy, dict: new Set([...easy, ...medium]) };
const players: FiestaPlayer[] = [
  { id: 1, name: "ANA" },
  { id: 2, name: "LEO" },
  { id: 3, name: "MAR" },
];
const ctx = (now: number, seed = 5): EngineCtx => ({ now, rng: seededRng(seed), words });

/** A party with the rules of its game `index` up, waiting */
function atRules(options: Parameters<typeof startParty>[1], index = 0): FiestaRunState {
  let s = startParty(INITIAL_FIESTA, options, ctx(0));
  if (index) s = goToGame(s, index, ctx(0));
  s = tick(s, ctx(99_999))!;
  s = advance(s, ctx(99_999))!;
  expect(s.phase).toBe("explain");
  expect(s.hold).toBe(true);
  return s;
}

describe("changing the game from its rules", () => {
  it("only whoever has the remote, and only with the rules up", () => {
    const s = atRules({ list: "todos", count: 5, players });
    expect(act(s, 2, { type: "changeGame" }, ctx(100_000))).toBeNull();
    const next = act(s, 1, { type: "changeGame" }, ctx(100_000))!;
    expect(next.phase).toBe("roulette");
    expect(changeGame(next, ctx(100_000))).toBeNull();
    expect(changeGame(practice(s, ctx(100_000))!, ctx(100_000))).toBeNull();
  });

  it("another game takes its place: same kind, not one of the party's, nothing else moves", () => {
    const s = atRules({ list: "mezcla", count: 5, players });
    const next = changeGame(s, ctx(100_000))!;
    expect(next.index).toBe(0);
    expect(next.plan).toHaveLength(5);
    expect(next.plan.slice(1)).toEqual(s.plan.slice(1));
    expect(s.plan).not.toContain(next.plan[0]);
    expect(GAME_INFO[next.plan[0]].kind).toBe(GAME_INFO[s.game!].kind);
    expect(next.roulette?.pick).toBe(next.plan[0]);
    expect(next.scores).toEqual(s.scores);
    expect(next.history).toHaveLength(0);
  });

  it("what was turned down doesn't come back while there are others", () => {
    let s = atRules({ list: "mezcla", count: 5, players });
    const outside = gamesFor("mezcla").filter((g) => !s.plan.includes(g)).length;
    const seen = new Set<FiestaGameId>([s.game!]);
    for (let i = 0; i < outside; i++) {
      s = changeGame(s, ctx(100_000, i))!;
      s = tick(s, ctx(s.deadline + 1))!;
      s = advance(s, ctx(s.deadline + 1))!;
      expect(seen.has(s.game!)).toBe(false);
      seen.add(s.game!);
    }
    expect(s.skipped).toHaveLength(outside);
  });

  it("every game once: it swaps places with a later one, and the last can't be changed", () => {
    const s = atRules({ list: "todos", count: ALL_GAMES, players });
    const next = changeGame(s, ctx(100_000))!;
    expect([...next.plan].sort()).toEqual([...s.plan].sort());
    expect(next.plan[0]).not.toBe(s.plan[0]);
    expect(canChangeGame(atRules({ list: "todos", count: ALL_GAMES, players }, s.plan.length - 1))).toBe(false);
  });

  it("by hand: back to the grid; the trial party's games are the ones they are", () => {
    let s = startParty({ ...INITIAL_FIESTA, choose: "hand" }, { list: "mezcla", count: 5, players }, ctx(0));
    s = advance(chooseGame(s, "existe")!, ctx(0))!;
    expect(s.phase).toBe("explain");
    s = changeGame(s, ctx(10))!;
    expect(s.phase).toBe("roulette");
    expect(s.roulette?.hand).toBe(true);
    expect(s.roulette?.stopped).toBeFalsy();
    expect(canChangeGame(atRules({ list: "todos", count: 5, players, trial: true }))).toBe(false);
  });

  it("a new party forgets them", () => {
    const s = changeGame(atRules({ list: "todos", count: 5, players }), ctx(100_000))!;
    expect(s.skipped).toHaveLength(1);
    expect(startParty(s, { list: "todos", count: 5, players }, ctx(0)).skipped).toEqual([]);
  });
});

describe("the phone's keyboard", () => {
  const at = (game: FiestaGameId, phase: FiestaRunState["phase"], more: Partial<FiestaRunState> = {}) => ({
    ...INITIAL_FIESTA,
    game,
    phase,
    roundNo: 1,
    rounds: 5,
    practice: false,
    ...more,
  });

  it("stays from the first letters to the last round, between rounds too", () => {
    expect(keepsKeyboard(at("sinLaE", "order"), 1)).toBe(true);
    expect(keepsKeyboard(at("sinLaE", "play"), 1)).toBe(true);
    expect(keepsKeyboard(at("sinLaE", "result"), 1)).toBe(true);
    expect(keepsKeyboard(at("sinLaE", "result", { roundNo: 5 }), 1)).toBe(false);
    expect(keepsKeyboard(at("sinLaE", "result", { practice: true }), 1)).toBe(false);
    expect(keepsKeyboard(at("sinLaE", "explain"), 1)).toBe(false);
  });

  it("only for whoever types", () => {
    expect(typesIn(at("existe", "play"), 1)).toBe(false);
    const round = { typist: 2 } as unknown as FiestaRunState["round"];
    expect(typesIn(at("compartir", "play", { round }), 2)).toBe(true);
    expect(typesIn(at("compartir", "play", { round }), 1)).toBe(false);
  });
});
