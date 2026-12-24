import { describe, expect, it } from "vitest";

import enEasyJson from "../../data/en-easy.json";
import enHardJson from "../../data/en-hard.json";
import enRealJson from "../../data/en-real.json";
import easyJson from "../../data/easy.json";
import esRealJson from "../../data/es-real.json";
import hardJson from "../../data/hard.json";
import type { GameContext, PlayState } from "./games";
import {
  FALSO_FAKES,
  FALSO_FREEZE_MORE_MS,
  FALSO_FREEZE_MS,
  FALSO_LOOK_MS,
  FALSO_POINTS,
  FALSO_SHOW_MS,
  FALSO_SIZES,
  falso,
  falsoFound,
  falsoGain,
  type FalsoRound,
  type FalsoX,
} from "./games8";
import { wordsOfRound } from "./registry";
import type { FiestaPlayer } from "./types";
import { canForm, letterCounts, seededRng } from "./words";

const words = (j: unknown) => (j as { words: string[] }).words;
const LISTS = {
  es: { easy: words(easyJson), dict: new Set([...words(easyJson), ...words(hardJson), ...words(esRealJson)]) },
  en: { easy: words(enEasyJson), dict: new Set([...words(enEasyJson), ...words(enHardJson), ...words(enRealJson)]) },
};
const people = (n: number): FiestaPlayer[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
const three = people(3);
const make = (seed: number, language: "es" | "en" = "es", recent?: Set<string>) =>
  falso.create({ ...LISTS[language], rare: [], rng: seededRng(seed), players: three, recent } as GameContext) as FalsoRound;
const start = () => {
  const round = make(5);
  return { round, s: falso.initState!(round, three, seededRng(1)) };
};
const xOf = (s: PlayState | null) => s!.x as FalsoX;
const realOf = (r: FalsoRound, t = 0) => r.boards[t].words.map((_, i) => i).filter((i) => !r.boards[t].fakes.includes(i));

describe.each(["es", "en"] as const)("TABLERO FALSO's boards (%s)", (language) => {
  const { easy, dict } = LISTS[language];
  const common = new Set(easy);
  const rounds = Array.from({ length: 60 }, (_, i) => make(i + 1, language));

  it("always comes out: three boards, each one bigger, three made up in each", () => {
    for (const r of rounds) {
      expect(r).not.toBeNull();
      expect(r.boards.map((b) => b.words.length)).toEqual(FALSO_SIZES);
      for (const b of r.boards) {
        expect(b.fakes).toHaveLength(FALSO_FAKES);
        expect(new Set(b.words).size).toBe(b.words.length);
      }
    }
  });

  it("the made-up ones don't exist, the others are from Estándar, and all come out of the letters", () => {
    for (const r of rounds) {
      for (const b of r.boards) {
        const pool = letterCounts(b.letters.join("").toLowerCase());
        b.words.forEach((W, i) => {
          const w = W.toLowerCase();
          expect(canForm(w, pool), w).toBe(true);
          if (b.fakes.includes(i)) expect(dict.has(w), w).toBe(false);
          else expect(common.has(w), w).toBe(true);
        });
      }
    }
  });

  it("the order on the board doesn't give them away, and only one is of the shortest", () => {
    for (const r of rounds) {
      for (const b of r.boards) {
        const sorted = [...b.words].sort((p, q) => p.length - q.length || p.localeCompare(q, "es"));
        expect(b.words).toEqual(sorted);
        expect(b.fakes.filter((i) => b.words[i].length === 4).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("no real word is on two boards, and the made-up ones aren't noted as seen", () => {
    for (const r of rounds) {
      const real = r.boards.flatMap((b) => b.words.filter((_, i) => !b.fakes.includes(i)));
      expect(new Set(real).size, real.join()).toBe(real.length);
      expect([...wordsOfRound("falso", r)].map((w) => w.toUpperCase()).sort()).toEqual([...real].sort());
    }
  });
});

it("words the dictionaries don't have aren't called made up", () => {
  for (const w of ["dame", "dile", "dilo", "ponte", "prenda", "ninja", "gatito", "tenes", "mirame"]) expect(LISTS.es.dict.has(w), w).toBe(true);
  for (const w of ["raws", "cafes", "laws"]) expect(LISTS.en.dict.has(w), w).toBe(true);
});

describe("TABLERO FALSO", () => {
  it("the sooner, the more points; the same one doesn't count twice", () => {
    const { round, s } = start();
    const [a] = round.boards[0].fakes;
    let st = falso.act(round, s, 2, { i: a, t: 0 }, 1000)!;
    st = falso.act(round, st, 1, { i: a, t: 0 }, 1500)!;
    expect(falso.act(round, st, 1, { i: a, t: 0 }, 1600)).toBeNull();
    expect(falsoGain(xOf(st), 2)).toBe(FALSO_POINTS[0]);
    expect(falsoGain(xOf(st), 1)).toBe(FALSO_POINTS[1]);
    expect(falsoFound(xOf(st), 3)).toEqual([]);
  });

  it("a real one freezes, longer each time, and only whoever touched it", () => {
    const { round, s } = start();
    const [r1, r2] = realOf(round);
    const [a] = round.boards[0].fakes;
    const st = falso.act(round, s, 1, { i: r1, t: 0 }, 1000)!;
    expect(falso.act(round, st, 1, { i: a, t: 0 }, 1000 + FALSO_FREEZE_MS - 1)).toBeNull();
    expect(falso.act(round, st, 2, { i: a, t: 0 }, 1100)).not.toBeNull();
    const again = falso.act(round, st, 1, { i: r2, t: 0 }, 1000 + FALSO_FREEZE_MS)!;
    expect(xOf(again).frozenUntil[1]).toBe(1000 + 2 * FALSO_FREEZE_MS + FALSO_FREEZE_MORE_MS);
    expect(xOf(again).misses[1]).toBe(2);
  });

  it("ignores what isn't a touch, or is for a board that has gone", () => {
    const { round, s } = start();
    for (const v of ["CASA", null, { i: 0 }, { i: 99, t: 0 }, { i: 0, t: 1 }]) expect(falso.act(round, s, 1, v, 100)).toBeNull();
  });

  it("shows them when the time is up or everyone has the three, goes on, and ends after the third", () => {
    const { round, s } = start();
    expect(falso.onTick!(round, s, FALSO_LOOK_MS - 1, three, seededRng(1))).toBeNull();
    let st = s;
    for (const p of three) for (const i of round.boards[0].fakes) st = falso.act(round, st, p.id, { i, t: 0 }, 2000)!;
    st = falso.onTick!(round, st, 2100, three, seededRng(1))!;
    expect(xOf(st).phase).toBe("show");
    // (nothing counts by now)
    expect(falso.act(round, st, 1, { i: 0, t: 0 }, 2200)).toBeNull();
    let ms = 2100 + FALSO_SHOW_MS;
    st = falso.onTick!(round, st, ms, three, seededRng(1))!;
    expect(xOf(st)).toMatchObject({ t: 1, phase: "look", at: ms });
    for (const step of [FALSO_LOOK_MS, FALSO_SHOW_MS, FALSO_LOOK_MS, FALSO_SHOW_MS]) {
      expect(falso.done(round, st, three)).toBe(false);
      ms += step;
      st = falso.onTick!(round, st, ms, three, seededRng(1))!;
    }
    expect(falso.done(round, st, three)).toBe(true);
    const out = falso.resolve(round, st, three, "todos");
    expect(out.players[1]).toMatchObject({ ok: true, label: "3 / 9", hits: 3, misses: 0, points: 3 * FALSO_POINTS[0] });
    expect(out.players[3].points).toBe(3 * FALSO_POINTS[2]);
    expect(out.teamOk).toBe(false);
  });
});
