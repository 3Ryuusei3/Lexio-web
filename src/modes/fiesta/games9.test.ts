import { describe, expect, it } from "vitest";

import enEasyJson from "../../data/en-easy.json";
import easyJson from "../../data/easy.json";
import { keepsKeyboard } from "../../components/fiesta/WordEntry";
import type { FiestaRunState } from "../../store/useFiestaStore";
import type { GameContext, PlayState } from "./games";
import { SOPA_COLS, SOPA_HINTS, SOPA_HINT_MS, SOPA_ROWS, sopa, sopaWords, type SopaRound, type SopaX } from "./games9";
import type { FiestaPlayer } from "./types";
import { seededRng } from "./words";

const LISTS = { es: (easyJson as { words: string[] }).words, en: (enEasyJson as { words: string[] }).words };
const people = (n: number): FiestaPlayer[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
const three = people(3);
const make = (seed: number, language: "es" | "en" = "es", players = three) => {
  const ctx: GameContext = { easy: LISTS[language], rare: [], dict: new Set(), rng: seededRng(seed), players };
  const round = sopa.create(ctx) as SopaRound;
  return { round, s: sopa.initState!(round, players, seededRng(1)) };
};
const lastOf = (s: PlayState | null, id: number) => (s!.x as SopaX).last[id];
const read = (r: SopaRound, w: string) => r.spots[w].map((c) => r.letters[c]).join("");

describe.each(["es", "en"] as const)("SOPA GIGANTE (%s)", (language) => {
  it("every word reads in its cells, in a line and never backwards", () => {
    const known = new Set(LISTS[language]);
    for (let seed = 1; seed <= 20; seed++) {
      const players = people(1 + (seed % 12));
      const { round } = make(seed, language, players);
      expect(round.letters).toHaveLength(SOPA_COLS * SOPA_ROWS);
      expect(round.letters.every((c) => c.length === 1)).toBe(true);
      expect(round.board.length).toBeGreaterThanOrEqual(sopaWords(players.length) - 2);
      expect(new Set(round.board).size).toBe(round.board.length);
      for (const w of round.board) expect(round.spots[w], w).toBeDefined();
      for (const [w, cells] of Object.entries(round.spots)) {
        expect(read(round, w)).toBe(w);
        expect(known.has(w.toLowerCase()), w).toBe(true);
        const step = cells[1] - cells[0];
        expect([1, SOPA_COLS, SOPA_COLS + 1, 1 - SOPA_COLS]).toContain(step);
        cells.forEach((c, i) => {
          if (!i) return;
          expect(c - cells[i - 1]).toBe(step);
          // (never round the edge)
          expect(Math.abs((c % SOPA_COLS) - (cells[i - 1] % SOPA_COLS))).toBeLessThanOrEqual(1);
        });
      }
    }
  }, 60_000);

  it("no hidden word is inside another one", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { board } = make(seed, language).round;
      for (const a of board) expect(board.filter((b) => b !== a && b.includes(a))).toEqual([]);
    }
  }, 60_000);
});

describe("SOPA GIGANTE, playing", () => {
  it("whoever types it first takes it; what isn't there is refused", () => {
    const { round, s } = make(4);
    const w = round.board[0];
    const one = sopa.act(round, s, 1, w.toLowerCase(), 1000)!;
    expect((one.x as SopaX).words[w]).toBe(1);
    expect(lastOf(sopa.act(round, one, 2, w, 1100), 2).reason).toBe("repeat");
    expect(lastOf(sopa.act(round, one, 2, "zzzz", 1100), 2).reason).toBe("notOnBoard");
    expect(lastOf(sopa.act(round, one, 2, "sol", 1100), 2).reason).toBe("short");
    const r = sopa.resolve(round, one, three, "todos");
    expect(r.players[1].points).toBeGreaterThan(0);
    expect(r.players[2].points).toBe(0);
  });

  it("together, a word that comes out by chance takes the team to its goal; on your own, only the hidden ones count", () => {
    const round = { letters: [], cols: 18, board: ["CASAS"], spots: { CASAS: [0], RATO: [1] }, parts: [], goal: 2 };
    let s = sopa.act(round, sopa.initState!(round, three, seededRng(1)), 1, "casas", 500)!;
    s = sopa.act(round, s, 2, "rato", 900)!;
    expect(sopa.resolve(round, s, three, "juntos")).toMatchObject({ teamOk: true, revealWord: "2 / 2" });
    expect(sopa.resolve(round, s, three, "todos")).toMatchObject({ revealWord: "1 / 1" });
  });

  it("a piece of a longer word says so, and is no mistake", () => {
    const round = { letters: [], cols: 18, board: ["CASAS"], spots: { CASAS: [0, 1, 2, 3, 4] }, parts: ["CASA"], goal: 1 };
    const s = sopa.act(round, sopa.initState!(round, three, seededRng(1)), 1, "casa", 500)!;
    expect(lastOf(s, 1).reason).toBe("part");
    expect((s.x as SopaX).wrong?.[1]).toBeUndefined();
  });

  it("after a while without a word, where one starts; it ends with all of them", () => {
    const { round, s } = make(7);
    const tick = (st: PlayState, ms: number) => sopa.onTick!(round, st, ms, three, seededRng(ms));
    expect(tick(s, SOPA_HINT_MS - 1)).toBeNull();
    let st = s;
    for (let i = 1; i <= SOPA_HINTS; i++) st = tick(st, SOPA_HINT_MS * i)!;
    const { hints } = st.x as SopaX;
    expect(new Set(hints).size).toBe(SOPA_HINTS);
    expect(tick(st, SOPA_HINT_MS * 9)).toBeNull();
    st = sopa.act(round, st, 1, hints[0], SOPA_HINT_MS * 9)!;
    expect((st.x as SopaX).hints).toEqual(hints.slice(1));
    for (const w of round.board) {
      expect(sopa.done(round, st, three)).toBe(false);
      if ((st.x as SopaX).words[w] === undefined) st = sopa.act(round, st, 2, w, 50_000)!;
      if (w === round.board[round.board.length - 1]) expect(sopa.done(round, st, three)).toBe(true);
    }
    expect(sopa.resolve(round, st, three, "juntos").teamOk).toBe(true);
  });

  it("the keyboard is up all along", () => {
    const s = { game: "sopa", round: {}, phase: "play", roundNo: 1, rounds: 1, practice: false } as unknown as FiestaRunState;
    expect(keepsKeyboard(s, 1)).toBe(true);
  });
});
