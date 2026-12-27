import { describe, expect, it } from "vitest";

import enEasyJson from "../../data/en-easy.json";
import enHardJson from "../../data/en-hard.json";
import easyJson from "../../data/easy.json";
import hardJson from "../../data/hard.json";
import { keepsKeyboard } from "../../components/fiesta/WordEntry";
import { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import { GAME_INFO, PLAYABLE_GAMES, gamesFor, partySize } from "./catalog";
import { goToGame, practice, startParty, type EngineCtx } from "./engine";
import type { GameContext, PlayState } from "./games";
import {
  FAROL_BITE,
  FAROL_OPTIONS,
  FAROL_RIGHT,
  FAROL_SHOW_MS,
  FAROL_TURNS,
  FAROL_VOTE_MS,
  FAROL_WRITE_MS,
  farol,
  setFarolDictionary,
  telepatia,
  unica,
  type FarolRound,
  type FarolX,
} from "./games6";
import { buildPlan } from "./plan";
import { ALL_GAMES, type FiestaPlayer } from "./types";
import { seededRng } from "./words";

const lists = (e: unknown, h: unknown) => {
  const easy = (e as { words: string[] }).words;
  const rare = (h as { words: string[] }).words;
  return { easy, rare, dict: new Set([...easy, ...rare]) };
};
const LISTS = { es: lists(easyJson, hardJson), en: lists(enEasyJson, enHardJson) };
const people = (n: number): FiestaPlayer[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
const three = people(3);
const ctx = (seed: number, language: "es" | "en" = "es", recent?: Set<string>): GameContext => ({
  ...LISTS[language],
  rng: seededRng(seed),
  players: three,
  recent,
});
const CROWD = PLAYABLE_GAMES.filter((g) => (GAME_INFO[g].minPlayers ?? 0) > 2);

describe("games for three or more", () => {
  it("they are ÚNICA, TELEPATÍA and FAROL, and only come out with enough people", () => {
    expect([...CROWD].sort()).toEqual(["farol", "telepatia", "unica"]);
    for (const list of ["juntos", "todos", "mezcla"] as const) {
      expect(gamesFor(list, undefined, [], 2).filter((g) => CROWD.includes(g))).toEqual([]);
      expect(buildPlan(20, list, seededRng(2), {}, [], 2).filter((g) => CROWD.includes(g))).toEqual([]);
    }
    expect(gamesFor("mezcla", undefined, [], 3)).toEqual(gamesFor("mezcla"));
    expect(partySize(ALL_GAMES, "mezcla", [], 2)).toBe(PLAYABLE_GAMES.length - CROWD.length);
  });

  it("a custom list keeps the ones it can play; with none left, a mix", () => {
    expect(gamesFor("custom", undefined, ["existe", "farol", "unica"], 2)).toEqual(["existe"]);
    const mix = gamesFor("custom", undefined, ["telepatia", "farol", "unica"], 2);
    expect(mix.length).toBeGreaterThan(10);
    expect(mix.some((g) => CROWD.includes(g))).toBe(false);
  });

  it("someone leaves: the planned one gives its place to another", () => {
    const words = LISTS.es;
    const c: EngineCtx = { now: 0, rng: seededRng(4), words };
    let s = startParty(INITIAL_FIESTA, { list: "mezcla", count: 5, players: three }, c);
    s = goToGame({ ...s, plan: [s.plan[0], "farol", "unica", s.plan[3], s.plan[4]], players: people(2) }, 1, c);
    expect(s.plan).toHaveLength(5);
    expect(s.plan[1]).not.toBe("farol");
    expect(GAME_INFO[s.plan[1]].kind).toBe("long");
    expect(s.roulette?.pick).toBe(s.plan[1]);
    // …and by hand it isn't offered
    const grid = goToGame({ ...s, choose: "hand" }, 2, c);
    expect(grid.roulette?.options.some((g) => CROWD.includes(g))).toBe(false);
  });
});

describe("ÚNICA", () => {
  it("only the words nobody else wrote score; the long ones, more", () => {
    const round = unica.create(ctx(1))!;
    const sorted = [...round.valid].sort((a, b) => a.length - b.length);
    const short = sorted[0];
    const long = sorted[sorted.length - 1];
    let s = unica.initState!(round, three, seededRng(1));
    s = unica.act(round, s, 1, "zzzz", 10)!;
    expect(s.answers[1]).toBeUndefined();
    s = unica.act(round, s, 1, short.toLowerCase(), 20)!;
    // One word each
    expect(unica.act(round, s, 1, long, 30)).toBeNull();
    s = unica.act(round, s, 2, short, 40)!;
    expect(unica.done(round, s, three)).toBe(false);
    s = unica.act(round, s, 3, long, 50)!;
    expect(unica.done(round, s, three)).toBe(true);
    const r = unica.resolve(round, s, three, "todos");
    expect([r.players[1].ok, r.players[2].ok, r.players[3].ok]).toEqual([false, false, true]);
    expect(r.players[1].points).toBe(0);
    expect(r.players[3].points).toBeGreaterThanOrEqual(100);
    expect(r.revealWord).toBe(short);
  });
});

describe("TELEPATÍA", () => {
  it("every start has words to choose from, in both languages, and doesn't repeat", () => {
    for (const language of ["es", "en"] as const) {
      const recent = new Set<string>();
      const starts = [];
      for (let i = 1; i <= 8; i++) {
        const r = telepatia.create(ctx(i, language, recent))!;
        expect(r.valid.length).toBeGreaterThanOrEqual(8);
        expect(r.valid.every((w) => w.startsWith(r.start) && w.length > r.start.length)).toBe(true);
        recent.add(r.word.toLowerCase());
        starts.push(r.start);
      }
      expect(new Set(starts).size).toBe(8);
    }
  });

  it("the more who match, the more each one gets; alone, nothing", () => {
    const four = people(4);
    const round = telepatia.create(ctx(2))!;
    const [a, b] = round.valid;
    const play = (...words: string[]) => {
      let s: PlayState = telepatia.initState!(round, four, seededRng(1));
      words.forEach((w, i) => (s = telepatia.act(round, s, i + 1, w, 10)!));
      return telepatia.resolve(round, s, four, "juntos");
    };
    const r = play(a, a, a, b);
    expect(r.teamOk).toBe(true);
    expect(r.players[1].points).toBe(150);
    expect(r.players[4]).toMatchObject({ ok: false, points: 0 });
    expect(r.endKey).toBeUndefined();
    expect(play(a, a, a, a).endKey).toBe("fiesta.label.telepathy");
    const none = play(a, b, round.valid[2], round.valid[3]);
    expect(none.teamOk).toBe(false);
    expect(none.revealKey).toBe("fiesta.reveal.nobodyTogether");
  });

  it("says why a word doesn't do", () => {
    const round = telepatia.create(ctx(3))!;
    const s = telepatia.initState!(round, three, seededRng(1));
    const why = (w: string) => (telepatia.act(round, s, 1, w, 1)!.x as FarolX).last[1].reason;
    expect(why("zzzzz")).toBe("start");
    expect(why(`${round.start}aaaaaaaaaa`)).toBe("size");
    expect(why(`${round.start}zzq`)).toBe("notWord");
  });
});

describe("FAROL", () => {
  const round = farol.create(ctx(5))!;
  const start = () => {
    // (another language's round may have been made in between)
    setFarolDictionary(LISTS.es.dict);
    return farol.initState!(round, three, seededRng(1));
  };
  const xOf = (s: PlayState) => s.x as FarolX;
  const fake = (t: number, end: string) => round.turns[t].start + end;

  it("real words hardly anyone knows, made-up ones that don't exist, in both languages", () => {
    for (const language of ["es", "en"] as const) {
      const { dict, easy } = LISTS[language];
      const common = new Set(easy);
      for (let seed = 1; seed <= 6; seed++) {
        const r = farol.create(ctx(seed, language))!;
        expect(r.turns).toHaveLength(FAROL_TURNS);
        expect(new Set(r.turns.map((k) => k.start)).size).toBe(FAROL_TURNS);
        for (const k of r.turns) {
          expect(dict.has(k.word.toLowerCase())).toBe(true);
          expect(common.has(k.word.toLowerCase())).toBe(false);
          expect(k.word.startsWith(k.start)).toBe(true);
          expect(k.fillers).toHaveLength(FAROL_OPTIONS - 1);
          for (const f of k.fillers) {
            expect(f.startsWith(k.start)).toBe(true);
            expect(dict.has(f.toLowerCase())).toBe(false);
          }
        }
      }
    }
  });

  it("English: plenty of words picked by hand, all in the dictionary", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) farol.create(ctx(seed, "en"))!.turns.forEach((k) => seen.add(k.word));
    expect(seen.size).toBeGreaterThan(60);
    expect(seen.has("PAJAMA")).toBe(false);
  });

  it("refuses words that exist, another start, a wrong size and one already in", () => {
    let s = start();
    const why = (w: string, from = 1) => xOf(farol.act(round, s, from, w, 1)!).last[from].reason;
    expect(why(round.turns[0].word)).toBe("real");
    expect(why("zzzzz")).toBe("start");
    expect(why(fake(0, "z"))).toBe("size");
    s = farol.act(round, s, 2, fake(0, "zzqx"), 1)!;
    expect(why(fake(0, "zzqx"))).toBe("repeat");
    // One each
    expect(farol.act(round, s, 2, fake(0, "zzqy"), 1)).toBeNull();
  });

  it("written, voted and shown: points for finding the real one and for each one fooled", () => {
    let s = start();
    three.forEach((p) => (s = farol.act(round, s, p.id, fake(0, `zzq${"xyw"[p.id - 1]}`), 100)!));
    s = farol.onTick!(round, s, 200, three, seededRng(1))!;
    let x = xOf(s);
    expect(x.phase).toBe("vote");
    expect(x.options).toHaveLength(FAROL_OPTIONS);
    const at = (pred: (o: FarolX["options"][number]) => boolean) => x.options.findIndex(pred);
    const real = at((o) => !!o.real);
    // Not your own, nor for another word
    expect(farol.act(round, s, 1, { v: at((o) => o.by === 1), t: 0 }, 300)).toBeNull();
    expect(farol.act(round, s, 1, { v: real, t: 1 }, 300)).toBeNull();
    s = farol.act(round, s, 1, { v: real, t: 0 }, 300)!;
    expect(farol.act(round, s, 1, { v: at((o) => o.by === 2), t: 0 }, 310)).toBeNull();
    s = farol.act(round, s, 2, { v: at((o) => o.by === 1), t: 0 }, 320)!;
    s = farol.act(round, s, 3, { v: at((o) => o.by === 1), t: 0 }, 330)!;
    s = farol.onTick!(round, s, 400, three, seededRng(1))!;
    x = xOf(s);
    expect(x.phase).toBe("show");
    expect(x.pts).toEqual({ 1: FAROL_RIGHT + 2 * FAROL_BITE });
    expect(farol.onTick!(round, s, 500, three, seededRng(1))).toBeNull();
    s = farol.onTick!(round, s, 400 + FAROL_SHOW_MS, three, seededRng(1))!;
    expect(xOf(s)).toMatchObject({ phase: "write", t: 1, fakes: {}, votes: {} });
    const r = farol.resolve(round, s, three, "todos");
    expect(r.players[1]).toMatchObject({ ok: true, points: 200, hits: 3, labelVars: { right: 1, fooled: 2 } });
    expect(r.players[2]).toMatchObject({ ok: false, points: 0, misses: 1 });
    expect(r.revealWord).toBe(round.turns[0].word);
  });

  it("nobody writes nor votes: the main screen fills in, and it ends by itself", () => {
    let s = start();
    let ms = 0;
    for (let t = 0; t < FAROL_TURNS; t++) {
      expect(farol.onTick!(round, s, ms + FAROL_WRITE_MS - 1, three, seededRng(1))).toBeNull();
      s = farol.onTick!(round, s, (ms += FAROL_WRITE_MS), three, seededRng(1))!;
      expect(xOf(s).options).toHaveLength(FAROL_OPTIONS);
      s = farol.onTick!(round, s, (ms += FAROL_VOTE_MS), three, seededRng(1))!;
      expect(farol.done(round, s, three)).toBe(false);
      s = farol.onTick!(round, s, (ms += FAROL_SHOW_MS), three, seededRng(1))!;
    }
    expect(farol.done(round, s, three)).toBe(true);
    expect(ms).toBeLessThanOrEqual(farol.playMs(round, 1));
    const r = farol.resolve(round, s, three, "todos");
    expect(r.players[1]).toMatchObject({ ok: null, points: 0 });
    expect(r.revealWord).toBe(round.turns.map((k) => k.word).join(" · "));
  });

  it("a practice round has time for a whole word", () => {
    const c: EngineCtx = { now: 0, rng: seededRng(4), words: LISTS.es };
    let s = startParty(INITIAL_FIESTA, { list: "todos", count: 5, players: three }, c);
    s = { ...s, phase: "explain", hold: true, game: "farol", team: "todos" };
    s = practice(s, c)!;
    expect(s.phaseMs).toBe(FAROL_WRITE_MS + FAROL_VOTE_MS + FAROL_SHOW_MS);
    expect((s.round as FarolRound).turns).toHaveLength(FAROL_TURNS);
  });

  it("the keyboard: to write, not to vote, and back once voted if there's another word", () => {
    const at = (x: Partial<FarolX>): FiestaRunState => ({
      ...INITIAL_FIESTA,
      game: "farol",
      phase: "play",
      roundNo: 1,
      rounds: 1,
      round: { game: "farol", board: [], ...round },
      play: { answers: {}, x: { ...xOf(start()), ...x } },
    });
    expect(keepsKeyboard(at({}), 1)).toBe(true);
    expect(keepsKeyboard(at({ fakes: { 1: "CUXO" } }), 1)).toBe(false);
    expect(keepsKeyboard(at({ phase: "vote" }), 1)).toBe(false);
    expect(keepsKeyboard(at({ phase: "vote", votes: { 1: 0 } }), 1)).toBe(true);
    expect(keepsKeyboard(at({ phase: "show" }), 1)).toBe(true);
    expect(keepsKeyboard(at({ phase: "vote", votes: { 1: 0 }, t: FAROL_TURNS - 1 }), 1)).toBe(false);
    expect(keepsKeyboard(at({ phase: "show", t: FAROL_TURNS - 1 }), 1)).toBe(false);
  });
});
