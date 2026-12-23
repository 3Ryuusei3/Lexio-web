import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { getLanguageConstants } from "../../constant";
import { seeded } from "../../utils/giftHints";
import {
  dailyMechanics,
  dailySeconds,
  dailyTiles,
  drawDailyMechanics,
  hintOf,
  hintsDue,
  isDailyBoard,
  makeDailyBoard,
  nextDailyHint,
  pickDailyWord,
  turnAt,
  turnsFor,
  wordsFrom,
  type DailyBoard,
  type DailyDifficulty,
} from "./board";
import type { MechanicKey } from "../types";

const load = (file: string): string[] =>
  JSON.parse(readFileSync(new URL(`../../data/${file}.json`, import.meta.url), "utf8")).words;
const sorted = (s: string) => [...s].sort().join("");

const WORD = "camiones";
const WORDS = ["cama", "cine", "menos", "mision", "camion", "camino", "camisa", "amigos", "cosa", "mesa", "mina", "camiones"];
const make = (mechanics: MechanicKey[], seed = "x"): DailyBoard => {
  const { LETTERS, RARE_LETTERS } = getLanguageConstants("es");
  return makeDailyBoard({
    word: WORD,
    words: WORDS,
    mechanics,
    letters: LETTERS,
    rareLetters: RARE_LETTERS,
    rand: seeded(seed),
  });
};

describe("daily board", () => {
  it("draws the same tiles for everyone, in every shuffle", () => {
    const board = make(["hidden", "dark"]);
    // (as it comes from the database)
    const copy = JSON.parse(JSON.stringify(board)) as DailyBoard;
    expect(isDailyBoard(copy)).toBe(true);
    for (let turn = 0; turn < board.turns.length; turn++)
      expect(dailyTiles(copy, turn)).toEqual(dailyTiles(board, turn));
  });

  it("has an order for each 10 s of the round, never the word itself", () => {
    for (let i = 0; i < 50; i++) {
      const board = make(i % 2 ? ["fake", "still"] : ["dark"], `s${i}`);
      const seconds = dailySeconds(WORDS.length);
      expect(board.turns).toHaveLength(turnsFor(seconds));
      expect(turnAt(board, seconds * 1000 - 1)).toBe(board.turns.length - 1);
      board.turns.forEach((_, turn) => {
        const tiles = dailyTiles(board, turn);
        expect(sorted(tiles.filter((t) => !t.isFake).map((t) => t.letter).join(""))).toBe(sorted(WORD));
        expect(tiles.map((t) => t.letter).join("")).not.toContain(WORD);
      });
    }
  });

  it("each challenge marks one tile, never the same one", () => {
    for (let i = 0; i < 100; i++) {
      const board = make(["hidden", "still", "lightning", "dark", "fake"], `m${i}`);
      const stuckAt = new Set<number>();
      board.turns.forEach((_, turn) => {
        const tiles = dailyTiles(board, turn);
        for (const key of ["isHidden", "isStill", "isLightning", "isDark", "isFake"] as const)
          expect(tiles.filter((t) => t[key])).toHaveLength(1);
        expect(
          tiles.every((t) => [t.isHidden, t.isStill, t.isLightning, t.isDark].filter(Boolean).length <= 1),
        ).toBe(true);
        stuckAt.add(tiles.findIndex((t) => t.isStill));
      });
      // The tangled letter doesn't move
      expect(stuckAt.size).toBe(1);
      expect(WORD).not.toContain(board.fake);
    }
  });

  it("marks nothing that isn't one of the day's challenges", () => {
    const board = make(["first"]);
    expect(dailyMechanics(board)).toEqual({
      dark: false, fake: false, hidden: false, first: true, still: false, mirrored: false, lightning: false,
    });
    expect(dailyTiles(board, 0).some((t) => t.isHidden || t.isDark || t.isFake || t.isStill || t.isLightning)).toBe(false);
  });

  it("no gift letter nor hint shows the hidden letter, nor repeats a cell", () => {
    for (let i = 0; i < 50; i++) {
      const board = make(["hidden"], `h${i}`);
      const cells = [...board.gift, ...board.hints].map((c) => hintOf(board, c));
      expect(cells.length).toBeGreaterThan(WORDS.length);
      expect(cells.every((h) => h.word[h.index] !== WORD[board.hidden!])).toBe(true);
      expect(new Set(cells.map((h) => `${h.word}:${h.index}`)).size).toBe(cells.length);
    }
  });

  it("hints come by the clock and skip the words already found", () => {
    expect([0, 14_999, 15_000, 24_999, 25_000, 60_000].map(hintsDue)).toEqual([0, 0, 1, 1, 2, 5]);
    const board = make([]);
    const first = nextDailyHint(board, [], [])!;
    expect(first).toEqual(hintOf(board, board.hints[0]));
    expect(nextDailyHint(board, [first.word], [])!.word).not.toBe(first.word);
    expect(nextDailyHint(board, [], [first])).not.toEqual(first);
    expect(nextDailyHint(board, WORDS, [])).toBeNull();
  });

  it("one challenge in Estándar, one or two in Difícil, two in Experto", () => {
    const counts = (d: DailyDifficulty) =>
      new Set(Array.from({ length: 60 }, (_, i) => drawDailyMechanics(d, seeded(`${d}${i}`)).length));
    expect(counts("easy")).toEqual(new Set([1]));
    expect(counts("medium")).toEqual(new Set([1, 2]));
    expect(counts("hard")).toEqual(new Set([2]));
  });

  it.each([["es", ""], ["en", "en-"]])("%s: real boards of 12 to 24 words in every difficulty", (language, prefix) => {
    const lists = { easy: load(`${prefix}easy`), medium: load(`${prefix}medium`), hard: load(`${prefix}hard`) };
    const known = load(`${prefix}kids`);
    const { RARE_LETTERS } = getLanguageConstants(language);
    const rand = seeded(language);
    for (const difficulty of ["easy", "medium", "hard"] as const) {
      const { word, words } = pickDailyWord({
        difficulty, lists, known, rareLetters: RARE_LETTERS, used: new Set(), seen: new Set(), rand,
      });
      expect(words).toEqual(wordsFrom(word, lists[difficulty]));
      expect(words).toContain(word);
      expect(known).toContain(word);
      expect(words.length).toBeGreaterThanOrEqual(12);
      expect(words.length).toBeLessThanOrEqual(24);
      if (difficulty !== "easy") {
        const below = new Set(lists[difficulty === "hard" ? "medium" : "easy"]);
        expect(words.filter((w) => !below.has(w)).length).toBeGreaterThanOrEqual(3);
      }
    }
  }, 30_000);
});
