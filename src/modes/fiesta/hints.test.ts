import { describe, expect, it } from "vitest";

import { giftCount } from "../../utils/giftHints";
import { WORDS_PER_HINT } from "../arcade/lexio";
import { FIESTA_IDLE_HINT_MS, HELP, boardFound, startHints, stepHints } from "./hints";

const round = {
  letters: "CARTES".split(""),
  board: ["ARCE", "CARA", "CASA", "CASTRE", "CERA", "CESAR", "RATA", "RECTA", "SACRE", "TASA", "TECA", "TRAS"],
};
const key = (h: { word: string; index: number }) => `${h.word}:${h.index}`;

describe("FIESTA board hints", () => {
  it("start with the gift letter, only in the board games", () => {
    const h = startHints("bailan", round)!;
    expect(h.shown).toHaveLength(giftCount(round.board.length));
    expect(startHints("existe", round)).toBeNull();
    expect(startHints("patata", { letters: [], board: [] })).toBeNull();
  });

  it("give a letter every few words found and after a while without one", () => {
    const h = startHints("bailan", round)!;
    // (nothing yet)
    expect(stepHints(round, h, [], 1000)).toBeNull();
    const found = round.board.slice(0, WORDS_PER_HINT);
    const byWords = stepHints(round, h, found, 2000)!;
    expect(byWords.shown).toHaveLength(h.shown.length + 1);
    expect(byWords.byWords).toBe(1);
    // (the words reset the wait)
    expect(stepHints(round, byWords, found, 2000 + FIESTA_IDLE_HINT_MS - 1)).toBeNull();
    const idle = stepHints(round, byWords, found, 2000 + FIESTA_IDLE_HINT_MS)!;
    expect(idle.shown).toHaveLength(byWords.shown.length + 1);
    // Never twice on one letter, never on a word found
    const all = idle.shown.slice(h.shown.length);
    expect(new Set(idle.shown.map(key)).size).toBe(idle.shown.length);
    for (const x of all) expect(found).not.toContain(x.word);
  });

  it("PATATA: a letter in every word, two in the long ones, and more letters sooner", () => {
    const { idleMs, perWords, firstFrom } = HELP.patata!;
    const h = startHints("patata", round)!;
    for (const w of round.board) {
      const mine = h.shown.filter((x) => x.word === w);
      expect(mine.length).toBeGreaterThan(0);
      if (w.length >= firstFrom!) expect(mine.some((x) => x.index === 0)).toBe(true);
    }
    expect(new Set(h.shown.map(key)).size).toBe(h.shown.length);
    expect(stepHints(round, h, [], idleMs - 1)).toBeNull();
    const stuck = stepHints(round, h, [], idleMs)!;
    expect(stuck.shown).toHaveLength(h.shown.length + 1);
    expect(stepHints(round, stuck, [], idleMs * 2)!.shown).toHaveLength(h.shown.length + 2);
    expect(stepHints(round, h, round.board.slice(0, perWords), 1000)!.shown).toHaveLength(h.shown.length + 1);
  });

  it("COMPARTIR and EN ORDEN: twice the gift letters, one a word, and sooner when stuck", () => {
    for (const game of ["compartir", "enOrden"] as const) {
      const h = startHints(game, round)!;
      expect(h.shown).toHaveLength(Math.min(round.board.length, giftCount(round.board.length) * 2));
      expect(new Set(h.shown.map((x) => x.word)).size).toBe(h.shown.length);
      expect(stepHints(round, h, [], HELP[game]!.idleMs - 1)).toBeNull();
      expect(stepHints(round, h, [], HELP[game]!.idleMs)!.shown).toHaveLength(h.shown.length + 1);
    }
  });

  it("are the same on every screen (seeded by the board)", () => {
    const a = stepHints(round, startHints("bailan", round)!, [], FIESTA_IDLE_HINT_MS);
    const b = stepHints(round, startHints("bailan", round)!, [], FIESTA_IDLE_HINT_MS);
    expect(a).toEqual(b);
  });

  it("MEMORIZA: no letter to start nor by time, only for words found", () => {
    const h = startHints("memoriza", round)!;
    expect(h.shown).toEqual([]);
    expect(stepHints(round, h, [], FIESTA_IDLE_HINT_MS * 3)).toBeNull();
    const found = round.board.slice(0, HELP.memoriza!.perWords);
    expect(stepHints(round, h, found, 1000)!.shown).toHaveLength(1);
  });

  it("read the words found from either board shape", () => {
    expect(boardFound({ words: { CASA: 1, RATA: 2 } })).toEqual(["CASA", "RATA"]);
    expect(boardFound({ words: ["CASA"] })).toEqual(["CASA"]);
    expect(boardFound(undefined)).toEqual([]);
  });
});
