import { describe, expect, it } from "vitest";

import enEasyJson from "../../data/en-easy.json";
import enHardJson from "../../data/en-hard.json";
import easyJson from "../../data/easy.json";
import hardJson from "../../data/hard.json";
import { loadFullWords, loadTenWords } from "../../data/fullWords";
import { ROUND_INTRO_MS } from "../../constant";
import { keepsKeyboard } from "../../components/fiesta/WordEntry";
import type { FiestaRunState } from "../../store/useFiestaStore";
import type { GameContext, PlayState } from "./games";
import {
  DIEZ_COMMON,
  DIEZ_GOAL,
  DIEZ_GRACE_MS,
  DIEZ_LETTERS,
  DIEZ_LONGEST,
  DIEZ_SHOW_MS,
  DIEZ_TURNS,
  DIEZ_VOTE_MS,
  DIEZ_VOWELS,
  DIEZ_WRITE_MS,
  countVotes,
  diez,
  diezGain,
  diezHand,
  diezReview,
  diezWords,
  type DiezRound,
  type DiezX,
} from "./games11";
import type { FiestaPlayer } from "./types";
import { VOWELS, canForm, letterCounts, seededRng, setPartyLanguage } from "./words";

const words = (j: unknown) => (j as { words: string[] }).words;
const LISTS = {
  es: { easy: words(easyJson), rare: words(hardJson), full: [...(await loadFullWords("es")), ...(await loadTenWords("es"))] },
  en: { easy: words(enEasyJson), rare: words(enHardJson), full: [...(await loadFullWords("en")), ...(await loadTenWords("en"))] },
};
const three: FiestaPlayer[] = [1, 2, 3].map((id) => ({ id, name: `P${id}` }));
const make = (seed: number, language: "es" | "en" = "es") => {
  setPartyLanguage(language);
  return diez.create({ ...LISTS[language], dict: new Set(), rng: seededRng(seed), players: three } as GameContext) as DiezRound;
};
const xOf = (s: PlayState | null) => s!.x as DiezX;

/** Voted (all for 4) and with the letters down */
const writing = (seed = 5) => {
  const round = make(seed);
  let s = diez.initState!(round, three, seededRng(1));
  for (const p of three) s = diez.act(round, s, p.id, { v: 4, t: 0 }, 100)!;
  s = diez.onTick!(round, s, 200, three, seededRng(1))!;
  const hand = diezHand(round, xOf(s))!;
  const all = [...diezWords(hand.letters)];
  const say = (from: number, w: string, ms = 3000) => {
    s = diez.act(round, s, from, { w, t: xOf(s).t }, ms) ?? s;
    return xOf(s).last[from];
  };
  const wait = (ms: number) => (s = diez.onTick!(round, s, ms, three, seededRng(1)) ?? s);
  return { round, hand, all, say, wait, of: (n: number) => all.filter((w) => w.length === n), now: () => s };
};

/** Tests that go through the whole dictionary: slow on a busy machine */
const SLOW_TEST_MS = 60_000;

describe("the words of ten letters", () => {
  it("plurals and verbs' forms too, and none of another length", () => {
    const es = new Set(LISTS.es.full.filter((w) => w.length === 10));
    for (const w of ["cantaremos", "profesores", "escribirlo", "enseñanzas"]) expect(es.has(w), w).toBe(true);
    for (const w of ["aaaaaaaaaa", "cantaremox"]) expect(es.has(w), w).toBe(false);
    const en = new Set(LISTS.en.full.filter((w) => w.length === 10));
    for (const w of ["understand", "completing", "characters"]) expect(en.has(w), w).toBe(true);
    for (const list of [LISTS.es.full, LISTS.en.full]) expect(list.every((w) => /^[a-zñ]{4,10}$/.test(w))).toBe(true);
  });
});

describe.each(["es", "en"] as const)("DIEZ LETRAS's hands (%s)", (language) => {
  const rounds = Array.from({ length: 12 }, (_, i) => make(i + 1, language));
  const easy = new Set(LISTS[language].easy);

  it("three turns, a hand for each vote: ten letters with those vowels, none more than twice", () => {
    for (const r of rounds) {
      expect(r.turns).toHaveLength(DIEZ_TURNS);
      for (const turn of r.turns)
        turn.forEach((h, i) => {
          const letters = [...h.letters.toLowerCase()];
          expect(letters).toHaveLength(DIEZ_LETTERS);
          expect(letters.filter((c) => VOWELS.includes(c))).toHaveLength(DIEZ_VOWELS[i]);
          expect(Math.max(...letterCounts(h.letters).values())).toBeLessThanOrEqual(2);
          if (h.letters.includes("Q")) expect(h.letters).toContain("U");
        });
    }
  });

  it("there is always a common word of 7 or more, and `best` is the longest there is", () => {
    for (const h of rounds.slice(0, 2).flatMap((r) => r.turns.flat())) {
      const pool = letterCounts(h.letters.toLowerCase());
      expect([...easy].some((w) => w.length >= DIEZ_COMMON && canForm(w, pool))).toBe(true);
      expect(canForm(h.best.toLowerCase(), pool)).toBe(true);
      const longest = [...LISTS[language].easy, ...LISTS[language].rare, ...LISTS[language].full]
        .filter((w) => w.length > h.best.length && canForm(w, pool));
      expect(longest).toEqual([]);
    }
  }, SLOW_TEST_MS);
});

describe("DIEZ LETRAS, played", () => {
  it("the most voted comes out; a tie is drawn among them", () => {
    expect(countVotes({ 1: 5, 2: 5, 3: 3 }, seededRng(1))).toBe(5);
    const drawn = new Set(Array.from({ length: 40 }, (_, i) => countVotes({ 1: 3, 2: 6 }, seededRng(i))));
    expect([...drawn].sort()).toEqual([3, 6]);
    expect(DIEZ_VOWELS).toContain(countVotes({}, seededRng(2)));
  });

  it("one vote each, only 3 to 6; with all of them in, the letters drop before the clock runs", () => {
    const round = make(5);
    const s0 = diez.initState!(round, three, seededRng(1));
    expect(diez.act(round, s0, 1, { v: 7, t: 0 }, 10)).toBeNull();
    expect(diez.act(round, s0, 1, { v: 4, t: 1 }, 10)).toBeNull();
    expect(diez.act(round, s0, 1, { w: "casa", t: 0 }, 10)).toBeNull();
    const s1 = diez.act(round, s0, 1, { v: 4, t: 0 }, 10)!;
    expect(diez.act(round, s1, 1, { v: 5, t: 0 }, 20)).toBeNull();
    expect(diez.onTick!(round, s1, 500, three, seededRng(1))).toBeNull();
    // (the others don't vote: the time runs out)
    const x = xOf(diez.onTick!(round, s1, DIEZ_VOTE_MS, three, seededRng(1)));
    expect(x).toMatchObject({ phase: "write", vowels: [4], at: DIEZ_VOTE_MS + ROUND_INTRO_MS });
  });

  it("the longest stays; why the others don't count", () => {
    const g = writing();
    const [five] = g.of(5);
    const [six] = g.of(6);
    expect(g.say(1, five)).toMatchObject({ ok: true });
    expect(g.say(1, six)).toMatchObject({ ok: true });
    expect(g.say(1, five)).toMatchObject({ ok: false, reason: "done" });
    expect(g.say(1, "sol")).toMatchObject({ ok: false, reason: "short" });
    expect(g.say(1, "kkkk")).toMatchObject({ ok: false, reason: "letters" });
    const letters = [...g.hand.letters].slice(0, 7).join("");
    if (!g.all.includes(letters)) expect(g.say(1, letters)).toMatchObject({ ok: false, reason: "notWord" });
    expect(xOf(g.now()).best[0][1]).toBe(six);
  });

  it("points: ten a letter, and the bonus for everyone with the longest", () => {
    const g = writing();
    g.say(1, g.of(6)[0]);
    g.say(2, g.of(6)[1]);
    g.say(3, g.of(5)[0]);
    const end = 200 + ROUND_INTRO_MS + DIEZ_WRITE_MS;
    g.wait(end - 1);
    expect(xOf(g.now()).phase).toBe("write");
    g.wait(end);
    const x = xOf(g.now());
    expect(x.phase).toBe("show");
    expect([1, 2, 3].map((id) => diezGain(x, id))).toEqual([60 + DIEZ_LONGEST, 60 + DIEZ_LONGEST, 50]);
    // (sent just in time: it still gets in; later, no)
    expect(g.say(3, g.of(7)[0], end + DIEZ_GRACE_MS)).toMatchObject({ word: g.of(5)[0] });
    expect(g.say(3, g.of(7)[0], end + DIEZ_GRACE_MS - 1)).toMatchObject({ ok: true });
    expect(diezGain(xOf(g.now()), 1)).toBe(60);
  });

  it("nobody can do better: the turn ends; three turns and it's over", () => {
    const g = writing();
    for (const p of three) g.say(p.id, g.hand.best);
    let ms = 4000;
    g.wait(ms);
    expect(xOf(g.now()).phase).toBe("show");
    for (let t = 1; t < DIEZ_TURNS; t++) {
      g.wait((ms += DIEZ_SHOW_MS));
      expect(xOf(g.now())).toMatchObject({ phase: "vote", t, votes: {} });
      g.wait((ms += DIEZ_VOTE_MS));
      const { best } = diezHand(g.round, xOf(g.now()))!;
      for (const p of three) g.say(p.id, best, ms + ROUND_INTRO_MS);
      g.wait((ms += ROUND_INTRO_MS));
    }
    g.wait((ms += DIEZ_SHOW_MS));
    expect(diez.done(g.round, g.now(), three)).toBe(true);
    expect(ms).toBeLessThan(diez.playMs(g.round, 1));
    const res = diez.resolve(g.round, g.now(), three, "juntos");
    expect(res.teamOk).toBe(true);
    expect(DIEZ_GOAL).toBeLessThanOrEqual(DIEZ_TURNS * DIEZ_COMMON);
    expect(res.players[1].hits).toBe(DIEZ_TURNS);
    expect(diezReview(g.round, xOf(g.now()), three).every((w) => w.guessed)).toBe(true);
  });

  it("nobody writes: no points, and what there was is said", () => {
    const g = writing();
    g.wait(200 + ROUND_INTRO_MS + DIEZ_WRITE_MS);
    const res = diez.resolve(g.round, g.now(), three, "todos");
    expect(res.players[1]).toMatchObject({ ok: null, points: 0 });
    expect(res.revealWord).toBe(g.hand.best);
    expect(res.teamOk).toBe(false);
  });

  it("the keyboard: not to vote, up once voted and while writing, gone with everyone's words", () => {
    const g = writing();
    const at = (x: Partial<DiezX>, phase: FiestaRunState["phase"] = "play") =>
      keepsKeyboard({ game: "diez", round: g.round, phase, roundNo: 1, rounds: 1, practice: false, play: { answers: {}, x: { ...xOf(g.now()), ...x } } }, 1);
    expect(at({}, "order")).toBe(false);
    expect(at({ phase: "vote", votes: {} })).toBe(false);
    expect(at({ phase: "vote", votes: { 1: 4 } })).toBe(true);
    expect(at({ phase: "write" })).toBe(true);
    expect(at({ phase: "show" })).toBe(false);
    expect(at({}, "result")).toBe(false);
  });
});
