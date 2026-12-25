import { describe, expect, it } from "vitest";

import easyJson from "../../data/easy.json";
import mediumJson from "../../data/medium.json";
import type { GameContext, PlayState } from "./games";
import {
  DESTAPA_BLOCK_MS,
  DESTAPA_STEP_MS,
  ESCALERA_HINT_MS,
  ESCALERA_TURN_MS,
  LEXIDLE_GUESS_MS,
  LEXIDLE_SHOW_MS,
  LEXIDLE_SOLVE_POINTS,
  PAREJAS_PLACE_POINTS,
  PAREJAS_PREVIEW_MS,
  destapa,
  destapaShown,
  escalera,
  isAnagramPair,
  ladderDistance,
  ladderNeighbours,
  lexMarks,
  lexidle,
  parejas,
  parejasCards,
  setGamesDictionary,
  type DestapaX,
  type EscaleraX,
  type LexidleX,
  type ParejasX,
} from "./games5";
import { seededRng } from "./words";
import type { FiestaPlayer } from "./types";

const easy = (easyJson as { words: string[] }).words;
const medium = (mediumJson as { words: string[] }).words;
const dict = new Set([...easy, ...medium]);
setGamesDictionary(easy);
const players: FiestaPlayer[] = [
  { id: 1, name: "ANA" },
  { id: 2, name: "LEO" },
  { id: 3, name: "MAR" },
];
const ctxFor = (seed: number): GameContext => ({ rare: medium, easy, dict, rng: seededRng(seed), players });

describe("SE DESTAPA", () => {
  it("tiles show one by one (never all); a miss blocks; points for the tiles still hidden", () => {
    const round = { word: "CASAS", order: [4, 0, 2, 1, 3] };
    expect(destapaShown(round, 0)).toBe(1);
    expect(destapaShown(round, DESTAPA_STEP_MS * 10)).toBe(4);
    let s: PlayState = destapa.initState!(round, players, seededRng(1));
    s = destapa.act(round, s, 1, "cosas", 100)!;
    expect((s.x as DestapaX).last[1].reason).toBe("wrongSolve");
    // Blocked a moment
    expect((destapa.act(round, s, 1, "casas", 200)!.x as DestapaX).last[1].reason).toBe("wait");
    s = destapa.act(round, s, 1, "casas", 100 + DESTAPA_BLOCK_MS)!;
    s = destapa.act(round, s, 2, "casas", DESTAPA_STEP_MS * 3)!;
    const r = destapa.resolve(round, s, players, "todos");
    expect(r.players[1].ok).toBe(true);
    expect(r.players[1].points).toBeGreaterThan(r.players[2].points);
    expect(r.players[1].misses).toBe(1);
    expect(r.players[3].ok).toBeNull();
  });

  it("there is time to write it once every tile that shows is up", () => {
    const round = { word: "CASAS", order: [4, 0, 2, 1, 3] };
    const lastTile = DESTAPA_STEP_MS * (round.word.length - 2);
    expect(destapaShown(round, lastTile)).toBe(4);
    expect(destapa.playMs(round, 1) - lastTile).toBeGreaterThanOrEqual(9000);
  });
});

describe("ESCALERA", () => {
  it("builds a ladder of common words 4+ steps apart, and there's a way", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const r = escalera.create(ctxFor(seed))!;
      expect(r).not.toBeNull();
      expect(r.min).toBeGreaterThanOrEqual(4);
      expect(ladderDistance(r.start, r.target)).toBe(r.min);
    }
  });

  it("turns, one letter at a time, no dead ends; reaching it ends the game", () => {
    const r = escalera.create(ctxFor(2))!;
    let s: PlayState = escalera.initState!(r, players, seededRng(1));
    let x = s.x as EscaleraX;
    const first = x.turn!;
    const other = players.find((p) => p.id !== first)!.id;
    // Not your turn
    expect((escalera.act(r, s, other, "casa", 10)!.x as EscaleraX).last[other].reason).toBe("turn");
    // Two letters changed
    const far = r.start.slice(0, 2) === "ZZ" ? "AAAA" : `ZZ${r.start.slice(2)}`;
    expect((escalera.act(r, s, first, far, 10)!.x as EscaleraX).last[first].reason).toBe("oneLetter");
    // The best step each time, until the end
    let guard = 0;
    while (!escalera.done(r, s, players) && guard++ < 20) {
      x = s.x as EscaleraX;
      if (x.turn === null) {
        s = escalera.onTick!(r, s, 100 * guard, players, seededRng(1))!;
        x = s.x as EscaleraX;
      }
      const cur = x.chain[x.chain.length - 1].toLowerCase();
      const best = ladderNeighbours(cur)
        .filter((n) => !x.chain.includes(n.toUpperCase()))
        .sort((a, b) => ladderDistance(a, r.target) - ladderDistance(b, r.target))[0];
      s = escalera.act(r, s, x.turn!, best, 100 * guard)!;
    }
    x = s.x as EscaleraX;
    expect(x.reachedBy).not.toBeNull();
    expect(x.chain.length - 1).toBe(r.min);
    const res = escalera.resolve(r, s, players, "juntos");
    expect(res.teamOk).toBe(true);
    expect(res.endKey).toBe("fiesta.games.escalera.perfect");
  });

  it("a turn not used passes to the next one", () => {
    const r = escalera.create(ctxFor(3))!;
    const s: PlayState = escalera.initState!(r, players, seededRng(1));
    const before = (s.x as EscaleraX).turn;
    const after = escalera.onTick!(r, s, ESCALERA_TURN_MS + 10, players, seededRng(1))!;
    expect((after.x as EscaleraX).turn).not.toBe(before);
    expect((after.x as EscaleraX).event?.kind).toBe("timeout");
  });

  it("stuck: first the letter to change, on the next turn what to put; a step clears it", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const r = escalera.create(ctxFor(seed))!;
      const tick = (s: PlayState, ms: number) => escalera.onTick!(r, s, ms, players, seededRng(1));
      const s = escalera.initState!(r, players, seededRng(1));
      expect(tick(s, ESCALERA_HINT_MS - 1)).toBeNull();
      const one = tick(s, ESCALERA_HINT_MS)!;
      expect((one.x as EscaleraX).hint).toMatchObject({ index: expect.any(Number) });
      expect((one.x as EscaleraX).hint!.letter).toBeUndefined();
      // (only one a turn)
      expect(tick(one, ESCALERA_HINT_MS + 1000)).toBeNull();
      const next = tick(one, ESCALERA_TURN_MS + 10)!;
      const two = tick(next, ESCALERA_TURN_MS + 10 + ESCALERA_HINT_MS)!;
      const x = two.x as EscaleraX;
      expect(x.hint!.letter).toBeDefined();
      // What it says is a good step
      const word = [...r.start].map((c, i) => (i === x.hint!.index ? x.hint!.letter! : c)).join("");
      const done = escalera.act(r, two, x.turn!, word, ESCALERA_TURN_MS + 8000)!.x as EscaleraX;
      expect(done.dist).toBe(r.min - 1);
      expect(done.hint).toBeNull();
    }
  });
});

describe("LEXIDLE", () => {
  it("colours like Wordle (repeated letters too)", () => {
    expect(lexMarks("PERRO", "PERRO")).toEqual(["g", "g", "g", "g", "g"]);
    expect(lexMarks("RAPTO", "PERRO")).toEqual(["y", "x", "y", "x", "g"]);
    expect(lexMarks("ERROR", "PERRO")).toEqual(["y", "y", "g", "y", "x"]);
  });

  it("everyone sends at once; the reveal shows the closest; getting it ends it", () => {
    const r = { word: "PERRO" };
    let s: PlayState = lexidle.initState!(r, players, seededRng(1));
    expect((lexidle.act(r, s, 1, "casa", 10)!.x as LexidleX).last[1].reason).toBe("size");
    s = lexidle.act(r, s, 1, "perla", 100)!;
    s = lexidle.act(r, s, 2, "carro", 200)!;
    // One sends a word only once per try
    expect(lexidle.act(r, s, 1, "perro", 300)).toBeNull();
    expect(lexidle.onTick!(r, s, 1000, players, seededRng(1))).toBeNull();
    // Time's up for the try: its reveal
    s = lexidle.onTick!(r, s, LEXIDLE_GUESS_MS, players, seededRng(1))!;
    let x = s.x as LexidleX;
    expect(x.r).toBe(1);
    expect(x.best[0].id).toBe(1);
    expect(x.greens.slice(0, 3)).toEqual(["P", "E", "R"]);
    // During the reveal nothing is taken
    expect((lexidle.act(r, s, 3, "perro", LEXIDLE_GUESS_MS + 10)!.x as LexidleX).last[3].reason).toBe("wait");
    const next = LEXIDLE_GUESS_MS + LEXIDLE_SHOW_MS;
    for (const p of players) s = lexidle.act(r, s, p.id, p.id === 3 ? "perro" : "pesar", next + 100)!;
    // Everyone sent theirs: revealed at once
    s = lexidle.onTick!(r, s, next + 200, players, seededRng(1))!;
    x = s.x as LexidleX;
    expect(x.solvedBy).toEqual([3]);
    expect(lexidle.done(r, s, players)).toBe(true);
    const res = lexidle.resolve(r, s, players, "todos");
    expect(res.players[3].points).toBe(LEXIDLE_SOLVE_POINTS - 40);
  });
});

describe("PAREJAS", () => {
  it("pairs of anagrams; each phone its own order", () => {
    const r = parejas.create(ctxFor(1))!;
    for (const [a, b] of r.pairs) expect(isAnagramPair(a, b)).toBe(true);
    const a = parejasCards(r, 1).map((c) => c.word).join();
    const b = parejasCards(r, 2).map((c) => c.word).join();
    expect(a).not.toBe(b);
    expect(parejasCards(r, 1)).toHaveLength(12);
  });

  it("a race: places for the first ones, the game goes on until time or all", () => {
    const r = parejas.create(ctxFor(2))!;
    let s: PlayState = parejas.initState!(r, players, seededRng(1));
    // Nothing while the TV shows the words
    expect(parejas.act(r, s, 1, { pair: 0 }, 100)).toBeNull();
    const at = PAREJAS_PREVIEW_MS + 100;
    for (let k = 0; k < r.pairs.length; k++) s = parejas.act(r, s, 1, { pair: k }, at + k * 100)!;
    s = parejas.act(r, s, 2, { miss: true }, at)!;
    s = parejas.act(r, s, 2, { pair: 0 }, at + 50)!;
    expect(parejas.done(r, s, players)).toBe(false);
    const x = s.x as ParejasX;
    expect(x.podium).toEqual([1]);
    const res = parejas.resolve(r, s, players, "todos");
    expect(res.players[1].points).toBe(r.pairs.length * 40 + PAREJAS_PLACE_POINTS[0]);
    expect(res.players[2].misses).toBe(1);
    expect(res.players[3].ok).toBeNull();
  });
});
