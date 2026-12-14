/**
 * The infinite mode must keep exactly the rules the game had before the
 * mode registry: these are the old calculations, copied as they were.
 */
import { describe, expect, it } from "vitest";

import {
  EARLY_LEVELS,
  LEVEL_RANGES,
  SHOW_LETTERS_RANGE,
  SHUFFLE_INTERVAL,
  START_TIME,
  getLanguageConstants,
} from "../constant";
import { calculateProbability } from "../utils";
import infiniteMode from "./infinite";
import dailyMode from "./daily";

const LEVELS = Array.from({ length: 150 }, (_, i) => i + 1);

// Old useSetMechanics
const oldChance = (level: number, type: keyof typeof LEVEL_RANGES) =>
  calculateProbability(level, {
    START: { LEVEL: LEVEL_RANGES[type].START, PERCENTAGE: 0 },
    END: { LEVEL: LEVEL_RANGES[type].END, PERCENTAGE: 100 },
  });

// Old useRemoveSeconds.getRandomSeconds
const oldSeconds = (levelsToAdvance: number, rand: number) => {
  switch (levelsToAdvance) {
    case 1:
      return rand < 0.3 ? 0 : rand < 0.6 ? 1 : rand < 0.9 ? 2 : 3;
    case 2:
      return rand < 0.45 ? 0 : rand < 0.7 ? 1 : rand < 0.95 ? 2 : 3;
    case 3:
      return rand < 0.7 ? 0 : rand < 0.9 ? 1 : 2;
    default:
      return rand < 0.6 ? 0 : rand < 0.85 ? 1 : rand < 0.95 ? 2 : 3;
  }
};

// Old useRandomWords.fitsLevel (strict and loose)
const oldFitsLevel = (
  w: string,
  level: number,
  strict: boolean,
  language: string,
  easy: Set<string>,
) => {
  const { WORD_LEVEL_RANGES, RARE_LETTERS } = getLanguageConstants(language);
  const rare = w.split("").filter((l) => RARE_LETTERS.includes(l)).length;
  const upper = w.toUpperCase();
  if (
    level >= WORD_LEVEL_RANGES.START.MIN &&
    level <= WORD_LEVEL_RANGES.START.MAX &&
    !WORD_LEVEL_RANGES.START.LETTERS.some((c) => upper.includes(c))
  )
    return false;
  if (
    level >= WORD_LEVEL_RANGES.MID.MIN &&
    level <= WORD_LEVEL_RANGES.MID.MAX &&
    !WORD_LEVEL_RANGES.MID.LETTERS.some((c) => upper.includes(c))
  )
    return false;
  if (!strict) return true;
  if (level <= EARLY_LEVELS.WARMUP.MAX)
    return (
      w.length >= EARLY_LEVELS.WARMUP.MIN_LEN &&
      w.length <= EARLY_LEVELS.WARMUP.MAX_LEN &&
      rare === 0 &&
      easy.has(w)
    );
  if (level <= EARLY_LEVELS.EARLY.MAX)
    return (
      w.length <= EARLY_LEVELS.EARLY.MAX_LEN &&
      rare <= EARLY_LEVELS.EARLY.MAX_RARE
    );
  return true;
};

// Same check as the new useRandomWords.fitsLevel, from the BoardSpec
const newFitsLevel = (
  w: string,
  level: number,
  strict: boolean,
  language: string,
  easy: Set<string>,
) => {
  const { board } = infiniteMode.levelConfig(level, {
    language,
    difficulty: "medium",
  });
  const { RARE_LETTERS } = getLanguageConstants(language);
  const rare = w.split("").filter((l) => RARE_LETTERS.includes(l)).length;
  const upper = w.toUpperCase();
  const r = board.letterRule;
  if (r?.combos && !r.combos.some((c) => upper.includes(c))) return false;
  if (r?.anyOf && !r.anyOf.some((c) => upper.includes(c))) return false;
  if (!strict) return true;
  const s = board.strict;
  if (s.minLen !== undefined && w.length < s.minLen) return false;
  if (s.maxLen !== undefined && w.length > s.maxLen) return false;
  if (s.maxRare !== undefined && rare > s.maxRare) return false;
  if (s.baseMustBeEasy && !easy.has(w)) return false;
  return true;
};

describe("infinite mode keeps the old rules", () => {
  it("time, goal, reveal and shuffle", () => {
    expect(infiniteMode.startTime).toBe(START_TIME);
    for (const level of LEVELS) {
      const c = infiniteMode.levelConfig(level, {
        language: "es",
        difficulty: "medium",
      });
      expect(c.objectivePct).toBe(45);
      expect(c.showLettersPct).toBe(
        calculateProbability(level, SHOW_LETTERS_RANGE),
      );
      expect(c.shuffleIntervalMs).toBe(SHUFFLE_INTERVAL);
    }
  });

  it("challenge chances by level", () => {
    for (const level of LEVELS) {
      const { mechanicChances } = infiniteMode.levelConfig(level, {
        language: "es",
        difficulty: "hard",
      });
      expect(mechanicChances).toEqual({
        dark: oldChance(level, "DARK_LETTER"),
        fake: oldChance(level, "FAKE_LETTER"),
        hidden: oldChance(level, "HIDDEN_LETTER"),
        first: oldChance(level, "FIRST_LETTER"),
        still: oldChance(level, "STILL_LETTER"),
        mirrored: oldChance(level, "MIRRORED_LETTER"),
      });
    }
  });

  it("levels to advance", () => {
    const cases: [number, number][] = [
      [0, 0],
      [44, 0],
      [45, 1],
      [69, 1],
      [70, 2],
      [89, 2],
      [90, 3],
      [99, 3],
      [100, 5],
    ];
    for (const [pct, levels] of cases) {
      expect(infiniteMode.levelsToAdvance(pct)).toBe(levels);
    }
  });

  it("seconds after a round", () => {
    const rands = [0, 0.29, 0.3, 0.44, 0.45, 0.59, 0.6, 0.69, 0.7, 0.84, 0.85, 0.89, 0.9, 0.94, 0.95, 0.99];
    for (const levelsToAdvance of [1, 2, 3, 5]) {
      for (const rand of rands) {
        for (const gameTime of [90, 8, 7, 6]) {
          const old = oldSeconds(levelsToAdvance, rand);
          const expected = gameTime - old > 5 ? -old : 0;
          expect(
            infiniteMode.secondsAfterRound!(
              { levelsToAdvance, isPerfect: false, gameTime },
              rand,
            ),
          ).toBe(expected || 0);
        }
      }
    }
    expect(
      infiniteMode.secondsAfterRound!(
        { levelsToAdvance: 5, isPerfect: true, gameTime: 40 },
        0.99,
      ),
    ).toBe(1);
  });

  it("board words allowed by level", () => {
    const words = [
      "casa", "mesa", "perro", "gatos", "arena", "lento", "nadar",
      "reloj", "taxis", "zorros", "queso", "kiwis", "jamones",
      "pantera", "estrella", "caminante", "borde", "luz", "oído",
      "train", "stone", "never", "quiz", "jazzy", "bonded",
    ];
    const easy = new Set(["casa", "mesa", "perro", "arena", "nadar", "stone", "never"]);
    for (const language of ["es", "en"]) {
      for (const level of LEVELS) {
        for (const w of words) {
          for (const strict of [true, false]) {
            expect(newFitsLevel(w, level, strict, language, easy)).toBe(
              oldFitsLevel(w, level, strict, language, easy),
            );
          }
        }
      }
    }
  });

  it("board sizes and easy share", () => {
    for (const level of LEVELS) {
      const { board } = infiniteMode.levelConfig(level, {
        language: "es",
        difficulty: "easy",
      });
      expect(board.wordLength).toEqual([4, 9]);
      // the first boards are small: level 1 exactly 12, levels 2–3 up to 14
      expect(board.wordCount).toEqual(level === 1 ? [12, 12] : level <= 3 ? [12, 14] : [12, 24]);
      expect(board.minEasyShare).toBe(
        level <= EARLY_LEVELS.WARMUP.MAX
          ? EARLY_LEVELS.WARMUP.MIN_EASY_SHARE
          : null,
      );
    }
  });
});

describe("daily mode", () => {
  it("one round, no time changes, its own challenges", () => {
    expect(dailyMode.singleRound).toBe(true);
    expect(dailyMode.secondsAfterRound).toBeUndefined();
    expect(dailyMode.generatesMechanics).toBe(false);
    expect(dailyMode.ranking).toBe("daily");
    expect(
      dailyMode.levelConfig(1, { language: "es", difficulty: "daily" })
        .objectivePct,
    ).toBe(45);
  });
});
