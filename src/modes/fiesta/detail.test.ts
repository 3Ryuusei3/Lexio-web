import { afterEach, describe, expect, it, vi } from "vitest";

import easyJson from "../../data/easy.json";
import mediumJson from "../../data/medium.json";
import { botAction } from "../../components/fiesta/lab/bots";
import { computeFiestaRounds, type FiestaGameRow } from "../../domain/fiestaRounds";
import { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import { gameDetail, type GameDetail } from "./detail";
import { act, advance, control, goToGame, practice, startParty, tick, type EngineCtx } from "./engine";
import type { DesordenRound, ExisteRound } from "./games";
import { setGamesDictionary } from "./games5";
import { setFarolDictionary } from "./games6";
import { setDerrumbeDictionary } from "./games7";
import { fiestaRecord, stepTrack } from "./record";
import { PLAYABLE_GAMES } from "./registry";
import type { FiestaGameId, FiestaPlayer } from "./types";
import { seededRng, setEveryWord } from "./words";

const easy = (easyJson as { words: string[] }).words;
const medium = (mediumJson as { words: string[] }).words;
const dict = new Set([...easy, ...medium]);
const words = { rare: medium, easy, dict };
const players: FiestaPlayer[] = ["ANA", "LEO", "MAR", "RAÚL"].map((name, i) => ({ id: 11 + i, name }));

/** The main screen: every step noted, as the controller does */
function host(games: FiestaGameId[], seed = 5) {
  const rng = seededRng(seed);
  const ctx = (): EngineCtx => ({ now: Date.now(), rng, words });
  let s: FiestaRunState = { ...INITIAL_FIESTA };
  const sent: { game: string; detail: GameDetail }[] = [];
  const go = (next: FiestaRunState | null) => {
    if (!next) return;
    if (next.history.length > s.history.length) {
      const played = next.history[next.history.length - 1];
      const detail = gameDetail(s.track?.log?.rounds, played.team, played.level);
      if (detail) sent.push({ game: played.game, detail });
    }
    s = { ...next, track: stepTrack(s, next, Date.now()) };
  };
  go({ ...startParty(s, { list: "mezcla", count: 5, players }, ctx()), plan: games });
  go(goToGame(s, 0, ctx()));
  return {
    get s() {
      return s;
    },
    sent,
    ctx,
    go,
    say: (from: number, value: unknown) => go(act(s, from, { type: "answer", value }, ctx())),
    /** On to the next screen */
    next: () => {
      if (!s.hold) vi.setSystemTime(Math.max(Date.now(), s.deadline) + 1);
      go(s.hold ? advance(s, ctx()) : tick(s, ctx()));
    },
    until(phase: FiestaRunState["phase"]) {
      for (let i = 0; i < 60 && s.phase !== phase; i++) this.next();
      expect(s.phase).toBe(phase);
    },
  };
}

describe("what's put in in each game", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setEveryWord(new Set());
  });
  const clock = () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000_000_000);
    setEveryWord(dict);
    setGamesDictionary(easy);
    setDerrumbeDictionary(easy);
    setFarolDictionary(dict);
  };

  it("DESORDEN: every try with its time and why it isn't good; who did nothing, too", () => {
    clock();
    const h = host(["desorden", "existe", "intrusa", "correcta", "rellena"]);
    h.until("play");
    const { word } = h.s.round as DesordenRound;
    const start = h.s.deadline - h.s.phaseMs;
    vi.setSystemTime(start + 2000);
    h.say(11, "zzzz");
    h.say(11, "perro");
    vi.setSystemTime(start + 3500);
    h.say(11, word);
    // (the same state again, or a tick: nothing new)
    h.go(tick(h.s, h.ctx()));
    h.until("score");
    const [{ game, detail }] = h.sent;
    expect(game).toBe("desorden");
    expect(detail.r).toHaveLength(5);
    expect(detail.r[0]).toMatchObject({
      w: [word], ok: 1, no: [12, 13, 14],
      a: { 11: [["ZZZZ", 2000, "notWord"], ["PERRO", 2000, "misfit"], [word, 3500]] },
    });
    expect(Object.keys(detail.r[0].p)).toHaveLength(4);
    expect(detail.r[1]).toMatchObject({ ok: 0 });
    // (sent: the next game starts empty)
    expect(h.s.track!.log).toEqual({});
  });

  it("the ones with a single answer: marked wrong when it is", () => {
    clock();
    const h = host(["existe", "intrusa", "correcta", "rellena", "desorden"]);
    h.until("play");
    const { real, word } = h.s.round as ExisteRound;
    h.say(11, real);
    h.say(12, !real);
    h.until("result");
    const [round] = h.s.track!.log!.rounds!;
    expect(round).toMatchObject({ w: [word], s: real ? "yes" : "no" });
    expect(round.a![11][0]).toHaveLength(2);
    expect(round.a![12][0][2]).toBe("wrong");
  });

  it("practice rounds aren't kept, nor a game ended halfway (but which one it was, is)", () => {
    clock();
    const h = host(["existe", "intrusa", "correcta", "rellena", "desorden"]);
    h.until("explain");
    h.go(practice(h.s, h.ctx()));
    expect(h.s.phase).toBe("play");
    h.say(11, true);
    h.until("result");
    expect(h.s.track!.log?.rounds).toBeUndefined();
    h.next();
    h.until("play");
    h.say(11, true);
    h.go(control(h.s, { type: "endParty", save: true }, h.ctx()));
    expect(h.sent).toEqual([]);
    expect(fiestaRecord(h.s)).toMatchObject({ early: true, cut: { g: "existe", screen: "play" } });
  });

  it("a game played again is noted", () => {
    clock();
    const h = host(["existe", "intrusa", "correcta", "rellena", "desorden"]);
    h.until("score");
    h.go(control(h.s, { type: "replay" }, h.ctx()));
    expect(fiestaRecord(h.s).again).toEqual([1]);
  });

  it("every game, played by the bots: something kept of each, and it fits", { timeout: 120_000 }, () => {
    clock();
    const dice = seededRng(9);
    vi.spyOn(Math, "random").mockImplementation(dice);
    const rows: FiestaGameRow[] = [];
    PLAYABLE_GAMES.forEach((id, n) => {
      const h = host([id, "existe", "intrusa", "correcta", "rellena"], 30 + n);
      for (let i = 0; i < 6000 && h.s.phase !== "score"; i++) {
        if (h.s.phase !== "play") {
          h.next();
          continue;
        }
        vi.setSystemTime(Date.now() + 400);
        for (const p of players) for (const [from, a] of botAction(h.s, p.id, 0.6)) h.go(act(h.s, from, a, h.ctx()));
        h.go(tick(h.s, h.ctx()));
      }
      expect(h.sent, id).toHaveLength(1);
      const { detail } = h.sent[0];
      const tries = detail.r.flatMap((r) => Object.values(r.a ?? {}).flat());
      expect(tries.length, id).toBeGreaterThan(0);
      expect(tries.every((x) => typeof x[0] === "string" && x[1] >= 0), id).toBe(true);
      if (id !== "gritos") expect(detail.r[0].w?.length, id).toBeGreaterThan(0);
      expect(JSON.stringify(detail).length, id).toBeLessThan(16_000);
      rows.push({ room: 1 + (n % 4), party: 900 + (n % 4), n, g: id, at: new Date(1_798_000_000_000 - n * 3_600_000).toISOString(), language: "es", data: detail });
    });
    const res = computeFiestaRounds(rows);
    expect(res.games).toHaveLength(PLAYABLE_GAMES.length);
    expect(res.total.games).toBe(PLAYABLE_GAMES.length);
    expect(res.whys.length).toBeGreaterThan(3);
    if (process.env.FIESTA_ROWS) void import("node:fs").then((fs) => fs.writeFileSync(process.env.FIESTA_ROWS!, JSON.stringify(rows)));
  });

  it("too much for the server: fewer tries of each one", () => {
    const tries = Array.from({ length: 40 }, (_, i) => [`PALABRA${i}`, 1000 * i, "notWord"] as [string, number, string]);
    const a = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [1000 + i, tries]));
    const p = Object.fromEntries(Object.keys(a).map((id) => [id, 100]));
    const d = gameDetail(Array.from({ length: 5 }, () => ({ w: ["CASA"], ok: 1 as const, ms: 9000, p, a })), "todos")!;
    expect(JSON.stringify(d).length).toBeLessThanOrEqual(30_000);
    expect(d.r).toHaveLength(5);
    expect(gameDetail([], "todos")).toBeNull();
  });
});
