import { describe, expect, it } from "vitest";

import enEasyJson from "../../data/en-easy.json";
import easyJson from "../../data/easy.json";
import { keepsKeyboard } from "../../components/fiesta/WordEntry";
import { INITIAL_FIESTA } from "../../store/useFiestaStore";
import { GAME_INFO, PLAYABLE_GAMES, gamesFor } from "./catalog";
import { act, advance, goToGame, startParty, tick, type EngineCtx } from "./engine";
import type { GameContext, PlayState } from "./games";
import {
  GRITOS_BUTTONS,
  GRITOS_MISS_MS,
  GRITOS_MS,
  GRITOS_POINTS,
  MIN_PAIR,
  ABECEDARIO_GRACE_MS,
  ABECEDARIO_MISS_MS,
  compareWords,
  cuenta,
  cuentaTotal,
  gritos,
  gritosGoal,
  gritosHint,
  gritosLetters,
  gritosOrderMs,
  nextWord,
  abecedario,
  wordsEach,
  type CuentaRound,
  type CuentaX,
  type GritosX,
  type AbecedarioRound,
  type AbecedarioX,
} from "./games10";
import type { FiestaPlayer } from "./types";
import { canForm, letterCounts, seededRng } from "./words";

const listOf = (json: unknown) => {
  const easy = (json as { words: string[] }).words;
  return { easy, rare: [], dict: new Set(easy) };
};
const LISTS = { es: listOf(easyJson), en: listOf(enEasyJson) };
const people = (n: number): FiestaPlayer[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
const ctx = (seed: number, n: number, language: "es" | "en" = "es"): GameContext => ({
  ...LISTS[language],
  rng: seededRng(seed),
  players: people(n),
});
const SIZES = [2, 3, 4, 5, 8, 12];

describe("quick games to play together", () => {
  it("always as a team, from two players on", () => {
    const pair = PLAYABLE_GAMES.filter((g) => GAME_INFO[g].minPlayers === MIN_PAIR);
    expect([...pair].sort()).toEqual(["abecedario", "cuenta", "gritos"]);
    expect(gamesFor("juntos", undefined, [], 1).filter((g) => pair.includes(g))).toEqual([]);
    expect(gamesFor("todos").filter((g) => pair.includes(g))).toEqual([]);
    // (nothing they need is only on the main screen)
    expect(gamesFor("juntos", undefined, [], 2, true)).toEqual(expect.arrayContaining(pair));
  });

  it("a whole game of each one goes through the engine", () => {
    for (const id of ["cuenta", "abecedario", "gritos"] as const) {
      const c = (now: number): EngineCtx => ({ now, rng: seededRng(now + 5), words: LISTS.es });
      const four = people(4);
      let s = startParty(INITIAL_FIESTA, { list: "juntos", count: 5, players: four }, c(0));
      s = goToGame({ ...s, plan: [id, ...s.plan.slice(1)] }, 0, c(0));
      let now = 0;
      for (let k = 0; k < 3000 && s.phase !== "score"; k++) {
        now += 200;
        s = (s.hold ? advance(s, c(now)) : tick(s, c(now))) ?? s;
        if (s.phase !== "play") continue;
        // They play as they should, one press at a time
        if (id === "abecedario") {
          const r = s.round as AbecedarioRound;
          const i = nextWord(r, s.play.x as AbecedarioX);
          if (i >= 0) s = act(s, r.owners[i], { type: "answer", value: r.words[i] }, c(now)) ?? s;
        } else if (id === "gritos") {
          const x = s.play.x as GritosX;
          const word = x.orders[1]?.word;
          const by = four.find((p) => x.buttons[p.id].includes(word));
          if (by) s = act(s, by.id, { type: "answer", value: word }, c(now)) ?? s;
        }
      }
      expect(s.phase, id).toBe("score");
      expect(s.history[0].game).toBe(id);
      if (id !== "cuenta") expect(s.history[0].level, id).toBe("full");
    }
  });
});

describe("CUENTA EXACTA", () => {
  /** Words (one each, none twice) that add up to the target */
  function solve(r: CuentaRound, n: number): string[] | null {
    const sizes = new Map<number, string[]>();
    for (const w of r.valid) sizes.set(w.length, [...(sizes.get(w.length) ?? []), w]);
    const seen = new Set<string>();
    const go = (left: number, sum: number, used: Record<number, number>): number[] | null => {
      if (!left) return sum === 0 ? [] : null;
      const key = `${left}|${sum}|${JSON.stringify(used)}`;
      if (sum < 0 || seen.has(key)) return null;
      seen.add(key);
      for (const [len, list] of sizes) {
        if ((used[len] ?? 0) >= list.length) continue;
        const rest = go(left - 1, sum - len, { ...used, [len]: (used[len] ?? 0) + 1 });
        if (rest) return [len, ...rest];
      }
      return null;
    };
    const lens = go(n, r.target, {});
    if (!lens) return null;
    const at: Record<number, number> = {};
    return lens.map((len) => sizes.get(len)![(at[len] = (at[len] ?? -1) + 1)]);
  }

  it("the number can always be made, whoever plays, and not with the first words that come", () => {
    for (const language of ["es", "en"] as const)
      for (const n of SIZES)
        for (let seed = 1; seed <= 6; seed++) {
          const r = cuenta.create(ctx(seed, n, language))!;
          const pool = letterCounts(r.letters.join(""));
          expect(r.valid.every((w) => w.length >= 4 && canForm(w, pool))).toBe(true);
          expect(r.target).toBeGreaterThan(n * 4);
          const words = solve(r, n);
          expect(words, `${language} ${n} #${seed}`).not.toBeNull();
          expect(new Set(words).size).toBe(n);
        }
  }, 60_000);

  it("exact with everyone in: over at once, and nobody can spoil it", () => {
    const three = people(3);
    const round: CuentaRound = { letters: [], valid: ["CASA", "SACO", "COSAS", "ACOSAS"], target: 14 };
    let s = cuenta.initState!(round, three, seededRng(1));
    const say = (id: number, w: string, ms = 10) => (s = cuenta.act(round, s, id, w, ms)!);
    const why = (id: number, w: string) => (cuenta.act(round, s, id, w, 1)!.x as CuentaX).last[id].reason;
    say(1, "casa");
    expect(why(2, "casa")).toBe("repeat");
    expect(why(2, "osa")).toBe("short");
    expect(why(2, "zzzz")).toBe("notWord");
    say(2, "acosas");
    expect(cuentaTotal(s, [1, 2, 3])).toBe(10);
    // Too many: someone changes theirs (the old one is free again)
    say(3, "cosas");
    expect(cuenta.done(round, s, three)).toBe(false);
    expect(cuenta.resolve(round, s, three, "juntos").teamOk).toBe(false);
    say(3, "saco", 500);
    expect(cuenta.done(round, s, three)).toBe(true);
    expect(cuenta.act(round, s, 1, "cosas", 600)).toBeNull();
    const r = cuenta.resolve(round, s, three, "juntos");
    expect(r.teamOk).toBe(true);
    expect(three.every((p) => r.players[p.id].ok && r.players[p.id].points === 100)).toBe(true);
    // (all of them as quick as the group)
    expect(Object.values(s.answers).map((a) => a.ms)).toEqual([500, 500, 500]);
  });

  it("someone who writes nothing doesn't spoil it: at the end, exact is exact", () => {
    const three = people(3);
    const round: CuentaRound = { letters: [], valid: ["CASA", "COSAS"], target: 9 };
    let s = cuenta.initState!(round, three, seededRng(1));
    s = cuenta.act(round, s, 1, "casa", 10)!;
    s = cuenta.act(round, s, 2, "cosas", 20)!;
    expect(cuenta.done(round, s, three)).toBe(false);
    const r = cuenta.resolve(round, s, three, "juntos");
    expect([r.teamOk, r.players[3].ok, r.players[1].ok]).toEqual([true, null, true]);
    // …and if they leave, it's over there and then
    s = cuenta.onTick!(round, s, 900, people(2), seededRng(1))!;
    expect(cuenta.done(round, s, people(2))).toBe(true);
  });

  it("the keyboard stays the whole game: the word can be changed", () => {
    const s = { ...INITIAL_FIESTA, game: "cuenta" as const, phase: "play" as const, roundNo: 1, rounds: 5 };
    expect(keepsKeyboard(s, 1)).toBe(true);
  });
});

describe("ABECEDARIO", () => {
  it("the alphabet, with ñ after n", () => {
    expect(["ZETA", "ÑU", "NUBE", "OCA", "CASA", "CAS"].sort(compareWords)).toEqual(["CAS", "CASA", "NUBE", "ÑU", "OCA", "ZETA"]);
  });

  it("words in order, as many each, and two that start the same, never with one player", () => {
    for (const language of ["es", "en"] as const)
      for (const n of SIZES)
        for (let seed = 1; seed <= 15; seed++) {
          const r = abecedario.create(ctx(seed, n, language))!;
          expect(r.words).toHaveLength(n * wordsEach(n));
          expect(new Set(r.words).size).toBe(r.words.length);
          expect([...r.words].sort(compareWords)).toEqual(r.words);
          for (const p of people(n)) expect(r.owners.filter((o) => o === p.id)).toHaveLength(wordsEach(n));
          const close = r.words.map((_, i) => i).filter((i) => r.words[i + 1]?.slice(0, 2) === r.words[i].slice(0, 2));
          expect(close.some((i) => r.owners[i] !== r.owners[i + 1]), `${language} ${n} #${seed}`).toBe(true);
        }
  }, 60_000);

  const three = people(3);
  const round: AbecedarioRound = { words: ["CAMA", "CASA", "GATO", "ZORRO"], owners: [1, 2, 3, 1] };
  const start = () => abecedario.initState!(round, three, seededRng(1));
  const xOf = (s: PlayState) => s.x as AbecedarioX;

  it("in order: everyone scores", () => {
    let s = start();
    // Not yours, or not your first one
    expect(abecedario.act(round, s, 2, "CAMA", 1)).toBeNull();
    expect(abecedario.act(round, s, 1, "ZORRO", 1)).toBeNull();
    for (const [id, w] of [[1, "CAMA"], [2, "CASA"], [3, "GATO"], [1, "ZORRO"]] as const) s = abecedario.act(round, s, id, w, 100)!;
    expect(abecedario.done(round, s, three)).toBe(true);
    const r = abecedario.resolve(round, s, three, "juntos");
    expect(r.teamOk).toBe(true);
    expect(three.map((p) => r.players[p.id].ok)).toEqual([true, true, true]);
    expect(r.players[1].label).toBe("CAMA · ZORRO");
  });

  it("almost at once counts; too soon it comes back and costs time, and the round goes on", () => {
    let s = start();
    s = abecedario.act(round, s, 2, "CASA", 1000)!;
    expect(abecedario.onTick!(round, s, 1000 + ABECEDARIO_GRACE_MS - 1, three, seededRng(1))).toBeNull();
    const saved = abecedario.act(round, s, 1, "CAMA", 1000 + ABECEDARIO_GRACE_MS - 1)!;
    expect(xOf(saved).laid).toEqual([0, 1]);
    // …nobody pressed the one before (and another one was waiting too: paid once)
    s = abecedario.act(round, s, 3, "GATO", 1400)!;
    s = abecedario.onTick!(round, s, 1000 + ABECEDARIO_GRACE_MS, three, seededRng(1))!;
    expect(xOf(s)).toMatchObject({ laid: [], pending: {}, misses: 1, miss: { i: 1, by: 2 } });
    expect(s.cutMs).toBe(ABECEDARIO_MISS_MS);
    expect(abecedario.done(round, s, three)).toBe(false);
    expect(abecedario.onTick!(round, s, 9000, three, seededRng(1))).toBeNull();
    // They can still make it, and everyone scores
    for (const [id, w] of [[1, "CAMA"], [2, "CASA"], [3, "GATO"], [1, "ZORRO"]] as const) s = abecedario.act(round, s, id, w, 9000)!;
    expect(abecedario.done(round, s, three)).toBe(true);
    const r = abecedario.resolve(round, s, three, "juntos");
    expect(r.teamOk).toBe(true);
    expect(three.map((p) => r.players[p.id].ok)).toEqual([true, true, true]);
  });

  it("whoever had laid theirs keeps the points; time's up is nobody's fault", () => {
    let s = start();
    s = abecedario.act(round, s, 1, "CAMA", 10)!;
    s = abecedario.act(round, s, 2, "CASA", 20)!;
    const r = abecedario.resolve(round, s, three, "juntos");
    expect(three.map((p) => r.players[p.id].ok)).toEqual([null, true, null]);
    expect(r.revealWord).toBe("GATO");
  });

  it("someone leaves: nobody waits for their words", () => {
    let s = start();
    s = abecedario.act(round, s, 2, "CASA", 10)!;
    s = abecedario.onTick!(round, s, 100, three.slice(1), seededRng(1))!;
    expect(xOf(s)).toMatchObject({ laid: [1], gone: [0, 3], miss: null });
    s = abecedario.act(round, s, 3, "GATO", 200)!;
    expect(abecedario.done(round, s, three.slice(1))).toBe(true);
  });
});

describe("A GRITOS", () => {
  const xOf = (s: PlayState) => s.x as GritosX;
  /** Every order is on somebody else's button, and no word is asked twice */
  const check = (x: GritosX, ids: number[]) => {
    const all = Object.values(x.buttons).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const id of ids) {
      expect(x.buttons[id]).toHaveLength(GRITOS_BUTTONS);
      const { word, letters } = x.orders[id];
      expect(x.buttons[id]).not.toContain(word);
      expect(all).toContain(word);
      expect([...letters].sort()).toEqual([...word].sort());
      expect(letters.join("")).not.toBe(word);
    }
    expect(new Set(ids.map((id) => x.orders[id].word)).size).toBe(ids.length);
  };

  it("a whole game as fast as it goes: there is always a word to shout", () => {
    for (const language of ["es", "en"] as const)
      for (const n of SIZES) {
        const c = ctx(n, n, language);
        const round = gritos.create(c)!;
        expect(round.goal).toBe(gritosGoal(n));
        let s = gritos.initState!(round, c.players, c.rng);
        const ids = c.players.map((p) => p.id);
        check(xOf(s), ids);
        for (let k = 0; k < 150; k++) {
          const from = ids[k % n];
          const { word } = xOf(s).orders[from];
          const by = ids.find((id) => xOf(s).buttons[id].includes(word))!;
          s = gritos.act(round, s, by, word, k * 100)!;
          expect(xOf(s).n).toBe(k + 1);
          check(xOf(s), ids);
        }
        const r = gritos.resolve(round, s, c.players, "juntos");
        expect(r.teamOk).toBe(true);
        // Two for each word: who shouted and who pressed
        expect(Object.values(r.players).reduce((a, p) => a + p.points, 0)).toBe(150 * 2 * GRITOS_POINTS);
      }
  }, 60_000);

  it("only one word has the letters of an order", () => {
    for (const language of ["es", "en"] as const) {
      const { easy } = LISTS[language];
      const r = gritos.create(ctx(3, 4, language))!;
      const key = (w: string) => [...w.toLowerCase()].sort().join("");
      const same = new Map<string, number>();
      for (const w of easy) same.set(key(w), (same.get(key(w)) ?? 0) + 1);
      for (const w of r.bank) expect(same.get(key(w)), w).toBe(1);
    }
  });

  it("one nobody asked for burns the clock; one that's gone, nothing", () => {
    const three = people(3);
    const round = gritos.create(ctx(1, 3))!;
    const s = gritos.initState!(round, three, seededRng(1));
    const asked = Object.values(xOf(s).orders).map((o) => o.word);
    const idle = xOf(s).buttons[1].find((w) => !asked.includes(w))!;
    const next = gritos.act(round, s, 1, idle, 100)!;
    expect(next.cutMs).toBe(GRITOS_MISS_MS);
    expect(xOf(next)).toMatchObject({ n: 0, misses: { 1: 1 } });
    expect(gritos.act(round, s, 1, "ZZZZ", 100)).toBeNull();
  });

  it("an order runs out, someone leaves or comes in: they all have one", () => {
    const three = people(3);
    const round = gritos.create(ctx(2, 3))!;
    let s = gritos.initState!(round, three, seededRng(1));
    expect(gritos.onTick!(round, s, 1000, three, seededRng(1))).toBeNull();
    const before = xOf(s).orders[1].word;
    s = gritos.onTick!(round, s, gritosOrderMs(0), three, seededRng(1))!;
    expect(xOf(s).orders[1].word).not.toBe(before);
    check(xOf(s), [1, 2, 3]);
    s = gritos.onTick!(round, s, 20_000, people(2), seededRng(1))!;
    expect(Object.keys(xOf(s).buttons)).toEqual(["1", "2"]);
    check(xOf(s), [1, 2]);
    s = gritos.onTick!(round, s, 21_000, [...people(2), { id: 9, name: "N" }], seededRng(1))!;
    check(xOf(s), [1, 2, 9]);
    // Alone: nobody to shout to, and nothing breaks
    s = gritos.onTick!(round, s, 22_000, people(1), seededRng(1))!;
    expect(gritos.onTick!(round, s, 22_100, people(1), seededRng(1))).toBeNull();
  });

  it("stuck: the first letters of the word, in their place", () => {
    const order = { word: "CAMINO", letters: ["N", "O", "C", "I", "M", "A"] };
    expect(gritosLetters(order, 0).join("")).toBe("NOCIMA");
    expect(gritosLetters(order, 1).join("")).toBe("CNOIMA");
    expect(gritosLetters(order, 2).join("")).toBe("CANOIM");
    expect([0, 0.5, 0.9].map(gritosHint)).toEqual([0, 1, 2]);
    expect(gritosOrderMs(0)).toBeGreaterThan(gritosOrderMs(10));
    expect(GRITOS_MS / gritosOrderMs(0)).toBeGreaterThan(3);
  });
});
