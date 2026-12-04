import { describe, expect, it } from "vitest";

import type { BoardSpec } from "../modes/types";
import { canFormWord, countLetters, pickBoard } from "./pickBoard";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const WORDS = ["remo", "mora", "amor", "roma", "ramo", "omar", "aroma", "morar", "tren", "rete", "terna", "antes", "santo"];
const BOARD: BoardSpec = {
  wordLength: [4, 6],
  wordCount: [3, 10],
  letterRule: null,
  strict: { minLen: 5, maxLen: 5 },
  minEasyShare: null,
};

describe("pickBoard", () => {
  it("picks a board word and every word its letters make", () => {
    for (let s = 1; s < 20; s++) {
      const { word, possibleWords } = pickBoard({ words: WORDS, easyWords: [], board: BOARD, rareLetters: [], rand: seeded(s) });
      expect(word).toHaveLength(5);
      expect(possibleWords).toContain(word);
      expect(possibleWords.length).toBeGreaterThanOrEqual(3);
      for (const w of possibleWords) expect(canFormWord(countLetters(w), countLetters(word))).toBe(true);
      // Shortest first
      expect(possibleWords.map((w) => w.length)).toEqual([...possibleWords.map((w) => w.length)].sort());
    }
  });

  it("relaxes the rules when nothing fits (never stuck)", () => {
    const board = { ...BOARD, wordCount: [50, 60] as [number, number] };
    const { word, possibleWords } = pickBoard({ words: WORDS, easyWords: [], board, rareLetters: [], rand: seeded(3) });
    expect(word).toBeTruthy();
    expect(possibleWords.length).toBeGreaterThan(0);
  });
});
