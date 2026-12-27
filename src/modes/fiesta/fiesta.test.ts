import { describe, expect, it } from "vitest";

import easyJson from "../../data/easy.json";
import mediumJson from "../../data/medium.json";
import { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import { GAMES } from "./registry";
import { GAME_INFO } from "./catalog";
import {
  AHORCADO_HIDDEN_POINTS,
  AHORCADO_LETTER_POINTS,
  AHORCADO_SOLVE_POINTS,
  ahorcado,
  type AhorcadoRound,
  type AhorcadoX,
} from "./games4";
import {
  SHORT_ROUNDS,
  correcta,
  CORRECTA_OPTIONS,
  desorden,
  existe,
  intrusa,
  rellena,
  type CorrectaRound,
  type GameContext,
  type PlayState,
  type RellenaRound,
} from "./games";
import {
  BAILAN_MIN_LEN,
  FISH_GAP_MS,
  GOLD_TIMES,
  MAS_LARGA_CLOSE,
  MAS_LARGA_EXTRA,
  MENTIRA_MS,
  PESCA_BLOCK_MS,
  POINTS_PER_LETTER,
  PESCA_MS,
  POTATO_MISS_MS,
  bailan,
  cleanWord,
  isSwimming,
  compartir,
  masLarga,
  mentira,
  nextInRing,
  patata,
  pesca,
  pescaStreak,
  sinLaE,
  type MasLargaX,
  type MentiraX,
  type PatataX,
  type PescaX,
  type Swim,
  swimOf,
  wordPoints,
} from "./games2";
import { enOrden, memoriza, memorizaNext, memorizaShowing, ownersNow, type EnOrdenRound, type EnOrdenX } from "./games3";
import { PRACTICE_MS, TRIAL_PLAN, TRIAL_SEED, act, advance, chooseGame, giveCaptain, goToGame, startParty, tick, type EngineCtx } from "./engine";
import { MIN_CROWD } from "./games6";
import { MIN_PAIR } from "./games10";
import { buildPlan, gamesFor, speedAt, teamFor } from "./plan";
import { modRules, scoreParts, streakMultiplier } from "./scoring";
import { canForm, letterCounts, missingLetters, seededRng } from "./words";
import { shareUnchanged } from "./share";
import { ALL_GAMES, type FiestaCount, type FiestaGameId, type FiestaPlayer } from "./types";

const easy = (easyJson as { words: string[] }).words;
const medium = (mediumJson as { words: string[] }).words;
const dict = new Set([...easy, ...medium]);
const players: FiestaPlayer[] = [
  { id: 1, name: "ANA" },
  { id: 2, name: "LEO" },
  { id: 3, name: "MAR" },
  { id: 4, name: "RAÚL" },
];
const ctxFor = (seed: number, who = players): GameContext => ({
  rare: medium,
  easy,
  dict,
  rng: seededRng(seed),
  players: who,
});

describe("trial party", () => {
  it("always the same games and the same boards, no twists", () => {
    const run = () => {
      const rng = seededRng(TRIAL_SEED);
      let s = startParty(
        { ...INITIAL_FIESTA, trial: true },
        { list: "todos", count: 10, players, trial: true },
        { now: 0, rng, words: { rare: medium, easy, dict } },
      );
      expect(s.plan).toEqual(TRIAL_PLAN);
      // The roulette stops by itself, then the main screen goes on
      s = tick(s, { now: 99999, rng, words: { rare: medium, easy, dict } })!;
      s = advance(s, { now: 99999, rng, words: { rare: medium, easy, dict } })!;
      return { game: s.game, round: s.round, mod: s.mod, choices: s.roulette?.choices };
    };
    const a = run();
    expect(a).toEqual(run());
    expect(a.mod).toBeNull();
    expect(a.choices).toBeUndefined();
  });
});

describe("plan", () => {
  it("has as many games as asked, short and long taking turns", () => {
    for (const count of [5, 10, 15, 20]) {
      const plan = buildPlan(count, "mezcla", seededRng(count));
      expect(plan).toHaveLength(count);
      plan.forEach((g, i) => expect(GAMES[g].kind).toBe(i % 2 === 0 ? "short" : "long"));
    }
  });

  it("never repeats a game twice in a row, nor before the others came out", () => {
    const plan = buildPlan(20, "mezcla", seededRng(3));
    for (let i = 1; i < plan.length; i++) expect(plan[i]).not.toBe(plan[i - 1]);
    const shorts = plan.filter((g) => GAMES[g].kind === "short");
    const kinds = gamesFor("mezcla", "short").length;
    // (as many as fit in a party of 20: there are more kinds than that)
    const first = Math.min(kinds, shorts.length);
    expect(new Set(shorts.slice(0, first)).size).toBe(first);
  });

  it("speeds up by quarters", () => {
    expect(speedAt(20, 0)).toBe(1);
    expect(speedAt(20, 5)).toBe(2);
    expect(speedAt(20, 19)).toBe(4);
  });

  it("a custom list only plays the games picked (and a short one plays as a mix)", () => {
    const picked: FiestaGameId[] = ["existe", "patata", "pesca"];
    const plan = buildPlan(10, "custom", seededRng(7), {}, picked);
    expect(plan).toHaveLength(10);
    expect(plan.every((g) => picked.includes(g))).toBe(true);
    expect(gamesFor("custom", undefined, ["existe", "patata"])).toEqual(gamesFor("mezcla"));
  });

  it("lists only play games that fit them", () => {
    expect(gamesFor("todos").every((g) => GAMES[g].teams.includes("todos"))).toBe(true);
    expect(gamesFor("juntos")).toContain("patata");
    expect(gamesFor("todos")).not.toContain("patata");
    expect(teamFor("existe", "juntos")).toBe("juntos");
  });
});

describe("scoring", () => {
  it("streaks multiply up to ×1.5", () => {
    expect(streakMultiplier(1)).toBe(1);
    expect(streakMultiplier(3)).toBeCloseTo(1.2);
    expect(streakMultiplier(12)).toBe(1.5);
  });

  it("adds speed, streak, round and comeback", () => {
    const p = scoreParts({ base: 100, speed: 1, streak: 1, round: 1, comeback: false });
    expect(p.total).toBe(150);
    const q = scoreParts({ base: 100, speed: 0, streak: 3, round: 2, comeback: true });
    expect(q.total).toBe(Math.round(240 * 1.25));
    expect(scoreParts({ base: 0, speed: 1, streak: 5, round: 2, comeback: true }).total).toBe(0);
  });
});

// Runs every generator against the full dictionary: slower than the default 5 s
const SLOW_TEST_MS = 60_000;

describe("games build valid rounds", () => {
  it("every game builds rounds with the real dictionary", () => {
    for (const id of Object.keys(GAMES) as FiestaGameId[]) {
      for (let seed = 1; seed <= 6; seed++) {
        expect(GAMES[id].create(ctxFor(seed)), `${id} #${seed}`).not.toBeNull();
      }
    }
  }, SLOW_TEST_MS);

  it("the room screens' catalog matches the games", () => {
    expect(Object.keys(GAME_INFO).sort()).toEqual(Object.keys(GAMES).sort());
    for (const id of Object.keys(GAMES) as FiestaGameId[]) {
      const g = GAMES[id];
      expect(GAME_INFO[id], id).toEqual({ kind: g.kind, teams: g.teams, ...(g.retired ? { retired: true } : {}),
        ...(GAME_INFO[id].minPlayers ? { minPlayers: ["cuenta", "abecedario", "gritos"].includes(id) ? MIN_PAIR : MIN_CROWD } : {}),
        // (which need a main screen: phones.test.ts)
        ...(GAME_INFO[id].tv ? { tv: true } : {}),
      });
    }
  });

  it("retired games stay out of every list", () => {
    expect(GAMES.mentira.retired).toBe(true);
    for (const list of ["juntos", "todos", "mezcla"] as const) expect(gamesFor(list)).not.toContain("mentira");
    expect(buildPlan(20, "mezcla", seededRng(3))).not.toContain("mentira");
  });

  it("short games play several rounds", () => {
    for (const id of Object.keys(GAMES) as FiestaGameId[]) {
      if (GAMES[id].kind === "short") expect(GAMES[id].rounds, id).toBe(SHORT_ROUNDS);
    }
  });

  it("¿EXISTE?: made-up words are not in the dictionary", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = existe.create(ctxFor(seed))!;
      expect(dict.has(r.word.toLowerCase())).toBe(r.real);
    }
  });

  it("INTRUSA: exactly one option can't be made with the letters", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r = intrusa.create(ctxFor(seed))!;
      const pool = letterCounts(r.letters.join("").toLowerCase());
      const bad = r.options.filter((w) => !canForm(w.toLowerCase(), pool));
      expect(bad).toEqual([r.options[r.intruder]]);
    }
  });

  it("DESORDEN: the letters are scrambled and make the word", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r = desorden.create(ctxFor(seed))!;
      expect(r.letters.join("")).not.toBe(r.word);
      expect([...r.letters].sort().join("")).toBe(r.word.split("").sort().join(""));
      expect(r.valid).toContain(r.word);
    }
  });

  it("LA PALABRA CORRECTA: every letter in sight, only one option fits the slot", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const r = correcta.create(ctxFor(seed)) as CorrectaRound;
      expect(r.letters.every((c) => c !== "")).toBe(true);
      expect(r.options).toHaveLength(CORRECTA_OPTIONS);
      const target = r.board.find((b) => b.target)!;
      expect(target.word).toBe(r.options[r.right]);
      const pool = letterCounts(r.letters.join("").toLowerCase());
      r.options.forEach((w, i) => {
        expect(w.length).toBe(target.word.length);
        expect(missingLetters(w.toLowerCase(), pool)).toHaveLength(i === r.right ? 0 : 1);
      });
    }
  });

  it("SIN LA E: the banned letter is always the E", () => {
    for (let seed = 1; seed <= 10; seed++) expect(sinLaE.create(ctxFor(seed))?.banned).toBe("E");
  });

  it("EN ORDEN: every letter has an owner, several each with few players", () => {
    const two = players.slice(0, 2);
    const r = enOrden.create(ctxFor(4, two))!;
    expect(r.owners).toHaveLength(r.letters.length);
    for (const p of two) expect(r.owners.filter((o) => o === p.id).length).toBeGreaterThanOrEqual(3);
  });

  it("PESCA: many fish, most of them bad look-alikes", () => {
    const r = pesca.create(ctxFor(5))!;
    expect(r.fish.length).toBeGreaterThanOrEqual(45);
    expect(r.fish.filter((f) => !f.good).length).toBeGreaterThan(r.fish.filter((f) => f.good).length);
  });
});

describe("PESCA's lanes", () => {
  /** Every pair of swims of the same lane (or both sinking) too close */
  const clashes = (swims: Swim[], lifeMs: number) =>
    swims.flatMap((a, i) =>
      swims
        .slice(i + 1)
        .filter((b) => !!a.down === !!b.down && (a.down || a.lane === b.lane) && Math.abs(a.at - b.at) < lifeMs)
        .filter((b) => a.ltr !== b.ltr || Math.abs(a.at - b.at) < FISH_GAP_MS),
    );

  it("fish of a lane never swim over each other, nor the sinking ones: not at first, nor when they come back", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const round = pesca.create(ctxFor(seed))!;
      const rng = seededRng(seed);
      const swims: Swim[] = [...round.fish];
      let s: PlayState = pesca.initState!(round, players, rng);
      for (let ms = 0; ms < PESCA_MS; ms += 200) {
        const next = pesca.onTick!(round, s, ms, players, rng);
        if (!next) continue;
        const before = (s.x as PescaX).again;
        for (const [i, w] of Object.entries((next.x as PescaX).again)) if (before[Number(i)] !== w) swims.push(w);
        s = next;
      }
      expect(swims.length).toBeGreaterThan(round.fish.length);
      expect(clashes(swims, round.lifeMs)).toEqual([]);
      expect(swims.some((w) => w.down)).toBe(true);
      // They all get to the other side
      for (const w of swims) expect(w.at + round.lifeMs).toBeLessThanOrEqual(PESCA_MS);
    }
  });

  it("a good fish nobody catches keeps coming back until there is no time for it", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const round = pesca.create(ctxFor(seed))!;
      const rng = seededRng(seed);
      let s: PlayState = pesca.initState!(round, players, rng);
      for (let ms = 0; ms < PESCA_MS; ms += 200) s = pesca.onTick!(round, s, ms, players, rng) ?? s;
      const x = s.x as PescaX;
      // (gone, 1,5–5 s out of the water, and one more whole swim)
      round.fish.forEach((f, i) => {
        if (f.good) expect(swimOf(round, x, i).at + 2 * round.lifeMs + 5000 + FISH_GAP_MS, `seed ${seed}`).toBeGreaterThan(PESCA_MS);
      });
    }
  });
});

describe("answers", () => {
  it("RELLENA: a letter is for whoever takes it first", () => {
    const round: RellenaRound = { pattern: "CA_A", valid: ["S", "M"], options: ["S", "M", "X"] };
    let s: PlayState = { answers: {} };
    s = rellena.act(round, s, 1, "S", 100)!;
    expect(rellena.act(round, s, 2, "S", 200)).toBeNull();
    s = rellena.act(round, s, 2, "M", 300)!;
    // No letters left that fit: the round ends, the rest weren't at fault
    expect(rellena.done(round, s, players)).toBe(true);
    const r = rellena.resolve(round, s, players, "juntos");
    expect(r.teamOk).toBe(true);
    expect(r.endKey).toBe("fiesta.result.outOfLetters");
    expect(r.players[3].label).toBe("fiesta.label.noLetters");
  });

  it("RELLENA: a letter that doesn't fit fails the team", () => {
    const round: RellenaRound = { pattern: "CA_A", valid: ["S", "M", "P"], options: ["S", "M", "P", "X"] };
    const state = { answers: { 1: { value: "X", ms: 1 }, 2: { value: "S", ms: 2 } } };
    expect(rellena.resolve(round, state, players.slice(0, 2), "juntos").teamOk).toBe(false);
  });

  it("DESORDEN: wrong words are refused, the right one counts", () => {
    const round = { letters: ["S", "A", "C", "A"], valid: ["CASA"], word: "CASA" };
    let s = desorden.initState!(round, players, seededRng(1));
    s = desorden.act(round, s, 1, "saca", 100)!;
    expect(s.answers[1]).toBeUndefined();
    s = desorden.act(round, s, 1, "casa", 200)!;
    expect(s.answers[1].value).toBe("CASA");
  });

  it("EN ORDEN: letters tapped in turn make a word; anyone can undo", () => {
    const round: EnOrdenRound = {
      letters: ["S", "A", "C", "A"],
      owners: [1, 2, 1, 2],
      order: [1, 2],
      valid: ["CASA"],
      board: ["CASA"],
      goal: 1,
    };
    let s = enOrden.initState!(round, players, seededRng(1));
    // Not your letter: ignored
    expect(enOrden.act(round, s, 2, { k: "add", i: 0 }, 10)).toBeNull();
    s = enOrden.act(round, s, 1, { k: "add", i: 2 }, 10)!; // C
    s = enOrden.act(round, s, 2, { k: "add", i: 1 }, 20)!; // A
    s = enOrden.act(round, s, 2, { k: "undo" }, 25)!;
    expect((s.x as EnOrdenX).seq).toEqual([2]);
    s = enOrden.act(round, s, 2, { k: "add", i: 1 }, 30)!; // A
    s = enOrden.act(round, s, 1, { k: "add", i: 0 }, 40)!; // S
    s = enOrden.act(round, s, 2, { k: "add", i: 3 }, 50)!; // A
    s = enOrden.act(round, s, 1, { k: "send" }, 60)!;
    expect((s.x as EnOrdenX).words).toEqual({ CASA: 1 });
    expect(enOrden.done(round, s, players)).toBe(true);
    expect(enOrden.resolve(round, s, players, "juntos").teamOk).toBe(true);
  });
});

describe("a whole party", () => {
  const engineCtx = (rng: () => number, now: number): EngineCtx => ({
    now,
    rng,
    words: { rare: medium, easy, dict },
  });

  /** Plays until the podium: every phone answers something at once */
  function playParty(list: FiestaRunState["list"], answerRight: boolean, count: FiestaCount = 10) {
    const rng = seededRng(42);
    let now = 1_000_000;
    let s = startParty(INITIAL_FIESTA, { list, count, players }, engineCtx(rng, now));
    for (let guard = 0; guard < 5000 && s.phase !== "podium"; guard++) {
      if (s.phase === "play") {
        const round = s.round as Record<string, unknown>;
        for (const p of players) {
          const value =
            s.game === "existe"
              ? answerRight ? round.real : !round.real
              : s.game === "intrusa"
                ? answerRight ? round.intruder : ((round.intruder as number) + 1) % 4
                : s.game === "desorden"
                  ? answerRight ? (round.word as string) : "zzzz"
                  : s.game === "rellena"
                    ? (round.options as string[])[p.id % (round.options as string[]).length]
                    : s.game === "correcta"
                      ? answerRight ? round.right : ((round.right as number) + 1) % 3
                      : "zzzz";
          s = act(s, p.id, { type: "answer", value }, engineCtx(rng, now + 300)) ?? s;
        }
      }
      if (s.phase === "explain") {
        for (const p of players) s = act(s, p.id, { type: "ready" }, engineCtx(rng, now)) ?? s;
      }
      if (s.hold) {
        s = advance(s, engineCtx(rng, now)) ?? s;
        continue;
      }
      now = Math.max(now + 100, s.deadline);
      s = tick(s, engineCtx(rng, now)) ?? s;
    }
    return s;
  }

  it("ends on the podium with points, BABEL style, and a summary", () => {
    const s = playParty("todos", true);
    expect(s.phase).toBe("podium");
    expect(s.history).toHaveLength(10);
    expect(Object.values(s.scores).some((v) => v > 0)).toBe(true);
  });

  it("a party can't be lost: all wrong together, it still plays every game", () => {
    const s = playParty("juntos", false);
    expect(s.phase).toBe("podium");
    expect(s.history).toHaveLength(10);
    expect(s.gamesPlayed).toBe(10);
    expect(s.history.every((h) => h.team === "juntos" && h.level !== undefined)).toBe(true);
  });

  it("together, all right: every game made it and everyone got its bonus", () => {
    const s = playParty("juntos", true, 20);
    // (the games this test answers right)
    const shorts = s.history.filter((h) => ["existe", "intrusa", "desorden", "correcta"].includes(h.game));
    expect(shorts.length).toBeGreaterThan(0);
    for (const h of shorts) {
      expect(h.level).toBe("full");
      expect(h.bonus).toBeGreaterThan(0);
      for (const p of players) expect(h.points[p.id]).toBeGreaterThanOrEqual(h.bonus);
    }
  });

  it("twists: some games get one (never the first nor the last) and it changes the points", () => {
    const s = playParty("todos", true, 20);
    const mods = s.history.map((h) => h.mod ?? null);
    expect(mods[0]).toBeNull();
    expect(mods[mods.length - 1]).toBeNull();
    expect(mods.some((m) => m !== null)).toBe(true);
    // Never the same twist twice in a row
    for (let i = 1; i < mods.length; i++) if (mods[i]) expect(mods[i]).not.toBe(mods[i - 1]);
    // ×2: the same answer, twice the points
    const base = scoreParts({ base: 100, speed: 0.5, streak: 1, round: 1, comeback: false });
    const doble = modRules("doble");
    expect(scoreParts({ base: 100, speed: 0.5, streak: 1, round: doble.points, comeback: false, rules: doble }).total).toBe(base.total * 2);
    // Fire: the streak grows faster; lightning: speed counts double
    expect(streakMultiplier(3, modRules("fuego"))).toBe(1.5);
    expect(scoreParts({ base: 100, speed: 1, streak: 1, round: 1, comeback: false, rules: modRules("rayo") }).speed).toBe(100);
    expect(modRules("expres").time).toBeLessThan(1);
  });

  it("every game of the list once: as many as there are, none twice", () => {
    for (const list of ["juntos", "todos", "mezcla"] as const) {
      const plan = buildPlan(ALL_GAMES, list, seededRng(5));
      expect([...plan].sort()).toEqual([...gamesFor(list)].sort());
      expect(GAMES[plan[0]].kind).toBe("short");
    }
    const picked: FiestaGameId[] = ["existe", "patata", "tictac", "pesca"];
    expect(buildPlan(ALL_GAMES, "custom", seededRng(5), {}, picked).sort()).toEqual([...picked].sort());
    const s = playParty("mezcla", true, ALL_GAMES);
    expect(s.phase).toBe("podium");
    expect(new Set(s.history.map((h) => h.game)).size).toBe(gamesFor("mezcla").length);
  });

  it("by hand: the one with the remote (or the TV) marks each game, and all of them once ends on the podium", () => {
    const rng = seededRng(9);
    const c = (now: number) => engineCtx(rng, now);
    let now = 1_000_000;
    const picked: FiestaGameId[] = ["existe", "intrusa", "desorden", "correcta"];
    let s = startParty({ ...INITIAL_FIESTA, choose: "hand" }, { list: "custom", count: ALL_GAMES, players, picked }, c(now));
    expect(s.roulette?.hand).toBe(true);
    expect(s.roulette?.choices?.slice().sort()).toEqual([...picked].sort());
    // It waits: no clock, and no «continue» without a game
    expect(tick(s, c(now + 1e6))).toBeNull();
    expect(advance(s, c(now))).toBeNull();
    expect(act(s, players[1].id, { type: "stopRoulette", game: "correcta" }, c(now))).toBeNull();
    expect(act(s, s.captain!, { type: "stopRoulette" }, c(now))).toBeNull();
    expect(chooseGame(s, "patata")).toBeNull();
    // Another can be marked before going on; the remote's new owner picks
    s = act(s, s.captain!, { type: "stopRoulette", game: "correcta" }, c(now))!;
    s = giveCaptain(s, players[1].id)!;
    expect(s.roulette?.picker).toBe(players[1].id);
    s = act(s, players[1].id, { type: "stopRoulette", game: "desorden" }, c(now))!;
    const order: FiestaGameId[] = ["desorden", "correcta", "intrusa"];
    for (let guard = 0; guard < 500 && s.phase !== "podium"; guard++) {
      if (s.phase === "roulette" && !s.roulette!.stopped) {
        // What was played can't be picked again
        for (const h of s.history) expect(chooseGame(s, h.game)).toBeNull();
        s = chooseGame(s, order[s.index])!;
      }
      now = Math.max(now + 100, s.deadline);
      s = (s.hold ? advance(s, c(now)) : tick(s, c(now))) ?? s;
    }
    // (the last one left was marked by itself)
    expect(s.history.map((h) => h.game)).toEqual([...order, "existe"]);
  });

  it("by hand, a number of games: one can be played again", () => {
    const c = engineCtx(seededRng(9), 1_000_000);
    let s = startParty({ ...INITIAL_FIESTA, choose: "hand" }, { list: "mezcla", count: 5, players }, c);
    s = chooseGame(s, "existe")!;
    s = goToGame(s, 1, c);
    s = chooseGame(s, "existe")!;
    expect(s.plan.slice(0, 2)).toEqual(["existe", "existe"]);
    expect(s.plan).toHaveLength(5);
    // The trial party keeps its roulette and its games
    const trial = startParty({ ...INITIAL_FIESTA, choose: "hand" }, { list: "mezcla", count: 5, players, trial: true }, c);
    expect(trial.roulette?.hand).toBeUndefined();
    expect(trial.plan).toEqual(TRIAL_PLAN);
  });

  it("remontada: whoever is last picks between two games, and nothing is played twice", () => {
    const rng = seededRng(7);
    const now = 1_000_000;
    let s = startParty(INITIAL_FIESTA, { list: "todos", count: 10, players }, engineCtx(rng, now));
    // The first game has no choice (nobody has points yet)
    expect(s.roulette?.choices).toBeUndefined();
    const last = players[players.length - 1];
    const scores = Object.fromEntries(players.map((p, i) => [p.id, 500 - i * 100]));
    s = goToGame({ ...s, scores }, 2, engineCtx(rng, now));
    const { picker, choices } = s.roulette!;
    expect(picker).toBe(last.id);
    expect(choices).toHaveLength(2);
    expect(choices![0]).toBe(s.plan[2]);
    expect(GAMES[choices![1]].kind).toBe(GAMES[choices![0]].kind);
    // Only the picker, and only one of the two
    expect(act(s, players[0].id, { type: "stopRoulette", game: choices![1] }, engineCtx(rng, now))).toBeNull();
    const before = s.plan.filter((g) => g === choices![1]).length;
    const picked = act(s, picker!, { type: "stopRoulette", game: choices![1] }, engineCtx(rng, now))!;
    expect(picked.roulette?.pick).toBe(choices![1]);
    expect(picked.roulette?.stopped).toBe(true);
    expect(picked.plan[2]).toBe(choices![1]);
    expect(picked.plan.filter((g) => g === choices![1]).length).toBe(Math.max(1, before));
    expect(picked.plan).toHaveLength(s.plan.length);
  });

  it("reactions: an emoji from a phone, with a short wait between two", () => {
    const rng = seededRng(9);
    const now = 1_000_000;
    let s = startParty(INITIAL_FIESTA, { list: "todos", count: 5, players }, engineCtx(rng, now));
    s = act(s, players[0].id, { type: "react", emoji: 1 }, engineCtx(rng, now))!;
    expect(s.reactions).toEqual([{ n: 1, from: players[0].id, e: 1 }]);
    // Too soon, or an emoji that doesn't exist: ignored
    expect(act(s, players[0].id, { type: "react", emoji: 2 }, engineCtx(rng, now + 100))).toBeNull();
    expect(act(s, players[1].id, { type: "react", emoji: 99 }, engineCtx(rng, now))).toBeNull();
    for (let i = 0; i < 12; i++) s = act(s, players[1].id, { type: "react", emoji: 0 }, engineCtx(rng, now + 1000 * (i + 1)))!;
    expect(s.reactions).toHaveLength(8);
    expect(s.reactions[s.reactions.length - 1].n).toBe(13);
  });

  it("the first player has the remote: moves on from the phone and can pass it", () => {
    const rng = seededRng(5);
    const now = 1_000_000;
    let s = startParty(INITIAL_FIESTA, { list: "todos", count: 5, players }, engineCtx(rng, now));
    expect(s.captain).toBe(players[0].id);
    s = { ...s, roulette: { ...s.roulette!, stopped: true }, hold: true };
    // Someone else can't
    expect(act(s, players[1].id, { type: "advance" }, engineCtx(rng, now))).toBeNull();
    const next = act(s, players[0].id, { type: "advance" }, engineCtx(rng, now))!;
    expect(next.phase === "explain" || next.phase === "order").toBe(true);
    // Hand it over: now only the new one has it
    const passed = act(s, players[0].id, { type: "passCaptain", to: players[2].id }, engineCtx(rng, now))!;
    expect(passed.captain).toBe(players[2].id);
    expect(act(passed, players[0].id, { type: "advance" }, engineCtx(rng, now))).toBeNull();
  });

  it("after each game, its points screen waits for the main screen", () => {
    const rng = seededRng(3);
    let now = 1_000_000;
    let s = startParty(INITIAL_FIESTA, { list: "todos", count: 5, players }, engineCtx(rng, now));
    let sawScore = false;
    for (let guard = 0; guard < 3000 && s.history.length === 0; guard++) {
      if (s.phase === "explain") for (const p of players) s = act(s, p.id, { type: "ready" }, engineCtx(rng, now)) ?? s;
      if (s.hold) {
        s = advance(s, engineCtx(rng, now)) ?? s;
        continue;
      }
      now = Math.max(now + 100, s.deadline);
      s = tick(s, engineCtx(rng, now)) ?? s;
    }
    sawScore = s.phase === "score" && s.hold;
    expect(sawScore).toBe(true);
    expect(tick(s, engineCtx(rng, now + 60_000))).toBeNull();
    s = advance(s, engineCtx(rng, now))!;
    expect(s.phase).toBe("roulette");
    expect(s.index).toBe(1);
  });

  it("the roulette comes before every game; only its picker can stop it", () => {
    const rng = seededRng(7);
    const now = 1_000_000;
    const s = startParty(INITIAL_FIESTA, { list: "todos", count: 5, players }, engineCtx(rng, now));
    expect(s.phase).toBe("roulette");
    expect(s.roulette!.pick).toBe(s.plan[0]);
    const picker = s.roulette!.picker!;
    const other = players.find((p) => p.id !== picker)!.id;
    expect(act(s, other, { type: "stopRoulette" }, engineCtx(rng, now))).toBeNull();
    const stopped = act(s, picker, { type: "stopRoulette" }, engineCtx(rng, now))!;
    expect(stopped.roulette!.stopped).toBe(true);
    // Then it waits for the main screen: no clock
    expect(stopped.hold).toBe(true);
    expect(tick(stopped, engineCtx(rng, now + 60000))).toBeNull();
    const next = advance(stopped, engineCtx(rng, now))!;
    expect(next.phase).toBe("explain");
    expect(next.hold).toBe(true);
  });

  it("short games: the main screen moves on from round to round", () => {
    const rng = seededRng(9);
    let now = 1_000_000;
    let s = startParty(INITIAL_FIESTA, { list: "todos", count: 5, players }, engineCtx(rng, now));
    s = advance(tick(s, engineCtx(rng, now + 5000))!, engineCtx(rng, now))!; // roulette → rules
    s = advance(s, engineCtx(rng, now))!; // rules → command
    now = s.deadline;
    s = tick(s, engineCtx(rng, now))!; // play
    now = s.deadline;
    s = tick(s, engineCtx(rng, now))!; // result of round 1
    expect(s.phase).toBe("result");
    expect(s.hold).toBe(true);
    s = advance(s, engineCtx(rng, now))!;
    expect(s.phase).toBe("order");
    expect(s.roundNo).toBe(2);
  });
});

describe("typing games", () => {
  it("cleans typed words like the dictionaries (ñ stays)", () => {
    expect(cleanWord("  Camión ")).toBe("camion");
    expect(cleanWord("PIÑATA")).toBe("piñata");
  });

  it("MEMORIZA: the letters flash for a second at the start and every 20 s", () => {
    expect(memorizaShowing(500)).toBe(true);
    expect(memorizaShowing(1000)).toBe(false);
    expect(memorizaShowing(20500)).toBe(true);
    expect(memorizaShowing(21000)).toBe(false);
    expect(memorizaShowing(40500)).toBe(true);
    expect(memorizaNext(1000)).toBe(20000);
    expect(memorizaNext(41000)).toBeUndefined();
    const round = { letters: [], valid: ["CASA"], board: ["CASA"], goal: 1 };
    let s = memoriza.initState!(round, players, seededRng(1));
    s = memoriza.act(round, s, 1, "casa", 3000)!;
    expect(memoriza.done(round, s, players)).toBe(true);
  });

  it("SIN LA E: a word with the banned letter is refused, a good one counts", () => {
    const round = { letters: [], banned: "E", valid: ["PINTA", "TAPIR"] };
    let s: PlayState = sinLaE.initState!(round, players, seededRng(1));
    s = sinLaE.act(round, s, 1, "pinte", 100)!;
    expect((s.x as { last: Record<number, { reason?: string }> }).last[1].reason).toBe("banned");
    s = sinLaE.act(round, s, 1, "tapir", 200)!;
    expect(s.answers[1].value).toBe("TAPIR");
  });

  it("PATATA: only the holder writes; a miss burns the clock", () => {
    const round = { letters: [], valid: ["CASA"], board: ["CASA"], goal: 1 };
    let s: PlayState = patata.initState!(round, players, seededRng(1));
    const holder = (s.x as PatataX).holder!;
    const other = players.find((p) => p.id !== holder)!.id;
    expect((patata.act(round, s, other, "casa", 10)!.x as PatataX).last[other].reason).toBe("turn");
    s = patata.act(round, s, holder, "zzzz", 100)!;
    expect(s.cutMs).toBe(POTATO_MISS_MS);
    // Time's up with it in hand: boom
    const r = patata.resolve(round, s, players, "juntos");
    expect(r.players[holder].label).toBe("fiesta.label.boom");
    expect(r.teamOk).toBe(false);
  });

  it("PATATA: a right word passes it to someone else", () => {
    const round = { letters: [], valid: ["CASA", "SACO"], board: ["CASA"], goal: 1 };
    let s: PlayState = patata.initState!(round, players, seededRng(2));
    const holder = (s.x as PatataX).holder!;
    s = patata.act(round, s, holder, "casa", 100)!;
    expect((s.x as PatataX).holder).toBeNull();
    s = patata.onTick!(round, s, 200, players, seededRng(3))!;
    expect((s.x as PatataX).holder).not.toBe(holder);
    expect(patata.resolve(round, s, players, "juntos").teamOk).toBe(true);
  });

  it("TRIPLE MENTIRA: a fake letter used is uncovered; the clock uncovers the rest", () => {
    const round = { letters: ["C", "A", "S", "A", "X", "W", "K"], fakes: [4, 5, 6], valid: ["CASA"], board: ["CASA"], goal: 1 };
    let s: PlayState = mentira.initState!(round, players, seededRng(1));
    s = mentira.act(round, s, 1, "casax", 100) ?? s;
    expect((s.x as MentiraX).revealed).toEqual([4]);
    expect((s.x as MentiraX).revealedBy).toEqual([1]);
    // At 30 s left one is already out (the player's): the clock waits
    expect(mentira.onTick!(round, s, MENTIRA_MS - 30000, players, seededRng(1))).toBeNull();
    s = mentira.onTick!(round, s, MENTIRA_MS - 20000, players, seededRng(1))!;
    s = mentira.onTick!(round, s, MENTIRA_MS - 10000, players, seededRng(1))!;
    expect((s.x as MentiraX).revealed).toHaveLength(3);
    expect((s.x as MentiraX).revealedBy).toEqual([1, null, null]);
    // Any word with a fake letter uncovers it, even one the letters can't make
    const s2 = mentira.act(round, mentira.initState!(round, players, seededRng(1)), 2, "kkkk", 100)!;
    expect((s2.x as MentiraX).revealed).toEqual([6]);
  });

  it("PALABRA MÁS LARGA: the longest gives points for the time left; then more that long, a bonus each", () => {
    const round = { letters: [], valid: ["CASA", "CASAS", "COSAS"], longest: 5, longestWord: "CASAS" };
    let s: PlayState = masLarga.initState!(round, players, seededRng(1));
    s = masLarga.act(round, s, 1, "casas", 10000)!;
    s = masLarga.act(round, s, 2, "cosas", 40000)!;
    s = masLarga.act(round, s, 3, "casa", 100)!;
    // Done: shorter words don't count any more…
    expect((masLarga.act(round, s, 1, "casa", 41000)!.x as MasLargaX).last[1].reason).toBe("done");
    expect((masLarga.act(round, s, 1, "casas", 41000)!.x as MasLargaX).last[1].reason).toBe("repeat");
    expect(masLarga.done(round, s, players)).toBe(false);
    // …but another one just as long does (a bonus)
    s = masLarga.act(round, s, 1, "cosas", 42000)!;
    expect((s.x as MasLargaX).extra?.[1]).toEqual(["COSAS"]);
    const r = masLarga.resolve(round, s, players, "todos");
    expect(r.players[1].speed!).toBeGreaterThan(r.players[2].speed!);
    expect(r.players[1].points).toBe(r.players[2].points + MAS_LARGA_EXTRA);
    expect(r.players[1].hits).toBe(2);
    // Not the longest: still right, points by its size
    expect(r.players[3].ok).toBe(true);
    expect(r.players[3].points).toBe(4 * POINTS_PER_LETTER * 2 + MAS_LARGA_CLOSE);
  });

  it("PESCA: good fish add points; a bad one leaves you 2 s without fishing", () => {
    const fish = [
      { word: "CASA", good: true },
      { word: "COSA", good: true },
      { word: "CASX", good: false },
      { word: "SACO", good: true },
    ].map((f) => ({ ...f, at: 0, lane: 0, ltr: true }));
    const round = { letters: [], fish, lifeMs: 5000, board: [] };
    let s: PlayState = pesca.initState!(round, players, seededRng(1));
    s = pesca.act(round, s, 1, 0, 1000)!;
    s = pesca.act(round, s, 1, 1, 1100)!;
    s = pesca.act(round, s, 2, 2, 1200)!;
    // Player 2 caught a bad one: nothing for 2 s
    expect(pesca.act(round, s, 2, 3, 1300)).toBeNull();
    expect(pesca.done(round, s, players)).toBe(false);
    s = pesca.act(round, s, 2, 3, 1200 + PESCA_BLOCK_MS)!;
    expect(pesca.done(round, s, players)).toBe(true);
    const r = pesca.resolve(round, s, players, "todos");
    // Two good ones in a row: the second ×1.25
    expect(r.players[1].points).toBe(wordPoints("CASA") + Math.round(wordPoints("COSA") * 1.25));
    // The bad one broke the streak
    expect(r.players[2].points).toBe(wordPoints("SACO"));
    expect(r.players[2].misses).toBe(1);
    expect(r.players[1].ok).toBe(true);
  });

  it("PESCA: a golden fish is worth ×3, and the streak grows up to ×2", () => {
    const fish = ["CASA", "COSA", "SACO", "ASCO", "CASO", "OCAS"].map((word, i) => ({
      word,
      good: true,
      at: 0,
      lane: 0,
      ltr: true,
      ...(i === 0 ? { gold: true } : {}),
    }));
    const round = { letters: [], fish, lifeMs: 5000, board: [] };
    let s: PlayState = pesca.initState!(round, players, seededRng(1));
    fish.forEach((_, i) => {
      s = pesca.act(round, s, 1, i, 100 + i)!;
    });
    const x = s.x as PescaX;
    expect(x.bestStreak?.[1]).toBe(6);
    // ×3 (golden), then ×1.25, ×1.5, ×1.75, ×2, ×2
    const times = [GOLD_TIMES, 1.25, 1.5, 1.75, 2, 2];
    expect(x.pts?.[1]).toBe(fish.reduce((n, f, i) => n + Math.round(wordPoints(f.word) * times[i]), 0));
    expect(pescaStreak(10)).toBe(2);
  });

  it("PESCA: a fish that got away swims again later, while there is time", () => {
    const fish = [
      { word: "CASA", good: true, at: 0 },
      { word: "CASX", good: false, at: 0 },
    ].map((f) => ({ ...f, lane: 0, ltr: true }));
    const round = { letters: [], fish, lifeMs: 5000, board: [] };
    let s: PlayState = pesca.initState!(round, players, seededRng(1));
    expect(pesca.onTick!(round, s, 4000, players, seededRng(1))).toBeNull();
    s = pesca.onTick!(round, s, 5200, players, seededRng(1))!;
    const x = s.x as PescaX;
    // Both come back (the good one can still be caught), a bit later
    expect(Object.keys(x.again)).toEqual(["0", "1"]);
    expect(x.again[0].at).toBeGreaterThanOrEqual(5200 + 1500);
    expect(isSwimming(round, x, 0, x.again[0].at + 10)).toBe(true);
    // No time left for a whole swim: it doesn't come back
    const late = pesca.initState!(round, players, seededRng(1));
    expect(pesca.onTick!(round, late, PESCA_MS - 1000, players, seededRng(1))).toBeNull();
  });

  it("PATATA goes round the circle: everyone gets it in turn", () => {
    const four = [1, 2, 3, 4].map((id) => ({ id, name: `P${id}` }));
    expect(nextInRing([3, 1, 4, 2], four, 3)).toBe(1);
    expect(nextInRing([3, 1, 4, 2], four, 2)).toBe(3);
    // Someone left: skipped; someone new: at the end of the circle
    const now = [...four.filter((p) => p.id !== 4), { id: 9, name: "N" }];
    expect(nextInRing([3, 1, 4, 2], now, 1)).toBe(2);
    expect(nextInRing([3, 1, 4, 2], now, 2)).toBe(9);
    expect(nextInRing([3, 1, 4, 2], now, 4)).toBe(2);
  });

  it("EN ORDEN with more players than letters: the letters move on after each word", () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
    const round: EnOrdenRound = {
      letters: ["S", "O", "L"],
      owners: [1, 2, 3],
      order: [1, 2, 3, 4, 5, 6],
      valid: ["SOL"],
      board: ["SOL"],
      goal: 1,
    };
    let s = enOrden.initState!(round, many, seededRng(1));
    expect(ownersNow(round, s.x as EnOrdenX)).toEqual([1, 2, 3]);
    expect(enOrden.act(round, s, 4, { k: "add", i: 0 }, 10)).toBeNull();
    s = enOrden.act(round, s, 1, { k: "add", i: 0 }, 10)!;
    s = enOrden.act(round, s, 1, { k: "send" }, 20)!;
    // The next three players hold them now
    expect(ownersNow(round, s.x as EnOrdenX)).toEqual([4, 5, 6]);
    expect(enOrden.act(round, s, 4, { k: "add", i: 0 }, 30)).not.toBeNull();
  });

  it("Boards hold every word their letters make", () => {
    let made = 0;
    for (const g of [bailan, patata, compartir, memoriza, enOrden]) {
      for (let k = 0; k < 5; k++) {
        const r = g.create(ctxFor(k + 20)) as { letters: string[]; board: string[]; valid: string[] } | null;
        if (!r) continue;
        made++;
        // (every Estándar word of its letters; `valid` has the rare ones too)
        const pool = letterCounts(r.letters.join("").toLowerCase());
        expect([...r.board].sort()).toEqual(easy.filter((w) => canForm(w, pool)).map((w) => w.toUpperCase()).sort());
        for (const w of r.board) expect(r.valid).toContain(w);
      }
    }
    expect(made).toBe(25);
  }, SLOW_TEST_MS);

  it("LETRAS QUE BAILAN: only words of 4 letters or more", () => {
    for (let k = 0; k < 5; k++) {
      const r = bailan.create(ctxFor(k + 40))!;
      expect(r.valid.every((w) => w.length >= BAILAN_MIN_LEN)).toBe(true);
    }
    const round = bailan.create(ctxFor(41))!;
    const s = bailan.act(round, bailan.initState?.(round, players, seededRng(1)) ?? { answers: {} }, 1, "sol", 100);
    expect((s?.x as { last: Record<number, { reason?: string }> }).last[1].reason).toBe("short");
  });
});

describe("room sync", () => {
  it("keeps the objects that didn't change (screens don't redraw them)", () => {
    const prev = { a: { words: { CASA: 1 } }, b: [1, 2], c: { n: 1 } };
    const next = JSON.parse(JSON.stringify({ ...prev, c: { n: 2 } }));
    const out = shareUnchanged(prev, next);
    expect(out.a).toBe(prev.a);
    expect(out.b).toBe(prev.b);
    expect(out.c).toEqual({ n: 2 });
    expect(out).not.toBe(prev);
    expect(shareUnchanged(prev, JSON.parse(JSON.stringify(prev)))).toBe(prev);
  });
});

describe("AHORCADO", () => {
  const two: FiestaPlayer[] = [
    { id: 1, name: "ANA" },
    { id: 2, name: "LEO" },
  ];
  const round: AhorcadoRound = { word: "MARIPOSA" };
  const start = (): PlayState => {
    const s = ahorcado.initState!(round, two, seededRng(3));
    return { ...s, x: { ...(s.x as AhorcadoX), order: [1, 2], turn: 1 } };
  };

  it("letters in turns: points for each time it's there, misses hang", () => {
    let s = start();
    // Not your turn
    expect((ahorcado.act(round, s, 2, "a", 100)!.x as AhorcadoX).last[2].reason).toBe("turn");
    s = ahorcado.act(round, s, 1, "a", 100)!;
    let x = s.x as AhorcadoX;
    expect(x.letterPts[1]).toBe(2 * AHORCADO_LETTER_POINTS);
    expect(x.turn).toBeNull();
    s = ahorcado.onTick!(round, s, 200, two, seededRng(1))!;
    expect((s.x as AhorcadoX).turn).toBe(2);
    s = ahorcado.act(round, s, 2, "z", 300)!;
    x = s.x as AhorcadoX;
    expect(x.misses).toBe(1);
    expect(ahorcado.done(round, s, two)).toBe(false);
  });

  it("anyone solves any time; a wrong guess loses the next turn", () => {
    let s = start();
    s = ahorcado.act(round, s, 2, "mariposas", 100)!;
    expect((s.x as AhorcadoX).skip).toEqual([2]);
    // Blocked for a while
    expect((ahorcado.act(round, s, 2, "mariposa", 200)!.x as AhorcadoX).last[2].reason).toBe("wait");
    s = ahorcado.act(round, s, 1, "mariposa", 300)!;
    expect(ahorcado.done(round, s, two)).toBe(true);
    const r = ahorcado.resolve(round, s, two, "todos");
    expect(r.players[1].points).toBe(AHORCADO_SOLVE_POINTS + 8 * AHORCADO_HIDDEN_POINTS);
    expect(r.players[2].ok).toBe(false);
  });

  it("its rounds come from long common words", () => {
    const r = ahorcado.create(ctxFor(9));
    expect(r && r.word.length >= 8 && r.word.length <= 11).toBe(true);
  });
});

describe("practice round", () => {
  it("from the rules: a round that scores nothing, then back to the rules", () => {
    const rng = seededRng(7);
    const c = (now: number): EngineCtx => ({ now, rng, words: { rare: medium, easy, dict } });
    let s = startParty({ ...INITIAL_FIESTA }, { list: "todos", count: 5, players }, c(0));
    s = tick(s, c(99999))!;
    s = advance(s, c(99999))!;
    expect(s.phase).toBe("explain");
    const scores = { ...s.scores };
    // Only the remote (or the main screen) starts it
    expect(act(s, 2, { type: "practice" }, c(100000))).toBeNull();
    s = act(s, s.captain!, { type: "practice" }, c(100000))!;
    expect(s.phase).toBe("play");
    expect(s.practice).toBe(true);
    expect(s.phaseMs).toBeLessThanOrEqual(PRACTICE_MS);
    s = tick(s, c(s.deadline + 1))!;
    expect(s.phase).toBe("result");
    expect(s.hold).toBe(true);
    expect(s.scores).toEqual(scores);
    s = advance(s, c(300000))!;
    expect(s.phase).toBe("explain");
    expect(s.practice).toBe(false);
    expect(s.result).toBeNull();
    expect(s.history).toHaveLength(0);
  });
});

describe("the host (the remote)", () => {
  const c = (now: number): EngineCtx => ({ now, rng: seededRng(3), words: { rare: medium, easy, dict } });

  it("the first one in, unless the room picked someone who plays", () => {
    expect(startParty({ ...INITIAL_FIESTA }, { list: "todos", count: 5, players }, c(0)).captain).toBe(1);
    expect(startParty({ ...INITIAL_FIESTA, captainPick: 3 }, { list: "todos", count: 5, players }, c(0)).captain).toBe(3);
    expect(startParty({ ...INITIAL_FIESTA, captainPick: 99 }, { list: "todos", count: 5, players }, c(0)).captain).toBe(1);
  });

  it("the main screen can give the remote to another player", () => {
    const s = startParty({ ...INITIAL_FIESTA }, { list: "todos", count: 5, players }, c(0));
    expect(giveCaptain(s, 4)?.captain).toBe(4);
    expect(giveCaptain(s, 99)).toBeNull();
  });

  it("a practice round can be cut: back to the rules, nothing counted", () => {
    let s = startParty({ ...INITIAL_FIESTA }, { list: "todos", count: 5, players }, c(0));
    s = tick(s, c(99999))!;
    s = advance(s, c(99999))!;
    expect(act(s, s.captain!, { type: "stopPractice" }, c(100000))).toBeNull();
    s = act(s, s.captain!, { type: "practice" }, c(100000))!;
    expect(act(s, 2, { type: "stopPractice" }, c(100500))).toBeNull();
    s = act(s, s.captain!, { type: "stopPractice" }, c(100500))!;
    expect(s.phase).toBe("explain");
    expect(s.practice).toBe(false);
    expect(s.hold).toBe(true);
  });
});
