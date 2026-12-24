import { describe, expect, it } from "vitest";

import enEasyJson from "../../data/en-easy.json";
import enHardJson from "../../data/en-hard.json";
import easyJson from "../../data/easy.json";
import hardJson from "../../data/hard.json";
import { INITIAL_FIESTA } from "../../store/useFiestaStore";
import { ROUND_INTRO_MS } from "../../constant";
import { act, advance, goToGame, startParty, tick, type EngineCtx } from "./engine";
import type { ExisteRound, GameContext, RellenaRound } from "./games";
import type { PatataRound } from "./games2";
import { GAMES, wordsOfRound } from "./registry";
import { PLAYABLE_GAMES } from "./catalog";
import { canForm, formable, letterCounts, seededRng } from "./words";
import type { FiestaGameId } from "./types";
import { BOARD_HINT_GAMES } from "./hints";

type Json = { words: string[] };
const LISTS = {
  es: { easy: (easyJson as Json).words, rare: (hardJson as Json).words },
  en: { easy: (enEasyJson as Json).words, rare: (enHardJson as Json).words },
};
const players = [1, 2, 3, 4].map((id) => ({ id, name: `P${id}` }));
const contexts = Object.entries(LISTS).map(([language, l]) => ({
  language,
  easySet: new Set(l.easy),
  ctx: (seed: number, recent?: Set<string>): GameContext => ({
    ...l,
    dict: new Set([...l.easy, ...l.rare]),
    rng: seededRng(seed),
    players,
    recent,
  }),
}));

describe.each(contexts)("the words of the games ($language)", ({ ctx, easySet }) => {
  const base = ctx(1);
  it("every game can be made, all with Estándar words but ¿EXISTE? and FAROL", () => {
    for (const id of PLAYABLE_GAMES) {
      for (let seed = 1; seed <= 4; seed++) {
        const round = GAMES[id].create({ ...base, rng: seededRng(seed) });
        expect(round, id).not.toBeNull();
        if (id === "existe" || id === "farol") continue;
        for (const w of wordsOfRound(id, round)) expect(easySet.has(w.toLowerCase()), `${id}: ${w}`).toBe(true);
      }
    }
  });

  it("¿EXISTE?: its real words are rare ones, the made-up ones aren't words", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = GAMES.existe.create({ ...base, rng: seededRng(seed) }) as ExisteRound;
      const w = r.word.toLowerCase();
      expect(base.dict.has(w)).toBe(r.real);
      if (r.real) expect(easySet.has(w)).toBe(false);
    }
  });

  it("no real word counts as made up: RELLENA's wrong letters, PATATA's burns", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = GAMES.rellena.create({ ...base, rng: seededRng(seed) }) as RellenaRound;
      for (const c of r.options.filter((o) => !r.valid.includes(o)))
        expect(base.dict.has(r.pattern.replace("_", c).toLowerCase())).toBe(false);
      const p = GAMES.patata.create({ ...base, rng: seededRng(seed) }) as PatataRound;
      const pool = letterCounts(p.letters.join("").toLowerCase());
      for (const w of base.rare.filter((x) => canForm(x, pool))) expect(p.valid).toContain(w.toUpperCase());
    }
  });

  it("finds the words of some letters as the plain search does", () => {
    for (const letters of base.easy.filter((w) => w.length === 8).slice(0, 5)) {
      const pool = letterCounts(letters);
      expect(formable(letters, base.easy, 4)).toEqual(
        base.easy.filter((w) => w.length >= 4 && w.length <= 8 && canForm(w, pool)),
      );
    }
  });

  it("a board hardly has words seen lately", () => {
    const games = [...BOARD_HINT_GAMES] as FiestaGameId[];
    const seen = new Set<string>();
    let repeated = 0;
    let all = 0;
    for (let i = 0; i < 24; i++) {
      const id = games[i % games.length];
      const words = wordsOfRound(id, GAMES[id].create({ ...base, rng: seededRng(i + 1), recent: seen })).map((w) => w.toLowerCase());
      const again = words.filter((w) => seen.has(w)).length;
      expect(again / words.length, id).toBeLessThanOrEqual(0.35);
      repeated += again;
      all += words.length;
      for (const w of words) seen.add(w);
    }
    expect(repeated / all).toBeLessThan(0.2);
  });
});

describe("the letters drop in before the clock runs", () => {
  const words = contexts[0].ctx(1);
  const at = (now: number): EngineCtx => ({ now, rng: seededRng(5), words: { easy: words.easy, rare: words.rare, dict: words.dict } });

  it("a round lasts its whole time after them; what's answered meanwhile counts as at once", () => {
    let s = startParty(INITIAL_FIESTA, { list: "mezcla", count: 5, players }, at(0));
    s = goToGame({ ...s, plan: s.plan.map(() => "existe" as const) }, 0, at(0));
    s = tick(s, at(s.deadline))!;
    s = advance(s, at(10000))!; // rules
    s = advance(s, at(20000))!; // command
    const t = s.deadline;
    s = tick(s, at(t))!;
    expect(s.phase).toBe("play");
    expect(s.deadline - t).toBe(s.phaseMs + ROUND_INTRO_MS);
    const real = (s.round as ExisteRound).real;
    s = act(s, 1, { type: "answer", value: real }, at(t + 300))!;
    expect(s.play.answers[1].ms).toBe(0);
    s = act(s, 2, { type: "answer", value: real }, at(t + ROUND_INTRO_MS + 1000))!;
    expect(s.play.answers[2].ms).toBe(1000);
  });
});
