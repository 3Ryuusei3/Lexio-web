/**
 * Infinite mode: the classic game. Values come from src/constant (also read
 * by the level scripts); this file only gathers them as rules.
 */
import {
  EARLY_LEVELS,
  LEVEL_RANGES,
  LEVELS_TO_ADVANCE,
  SHOW_LETTERS_RANGE,
  SHUFFLE_INTERVAL,
  START_TIME,
  THRESHHOLD,
  getLanguageConstants,
} from "../constant";
import { calculateProbability } from "../utils";

import type {
  BoardSpec,
  GameModeDefinition,
  LevelConfig,
  LevelContext,
  MechanicKey,
  RoundTimeInput,
} from "./types";

const MECHANIC_RANGES: Record<
  Exclude<MechanicKey, "lightning">,
  keyof typeof LEVEL_RANGES
> = {
  dark: "DARK_LETTER",
  fake: "FAKE_LETTER",
  hidden: "HIDDEN_LETTER",
  first: "FIRST_LETTER",
  still: "STILL_LETTER",
  mirrored: "MIRRORED_LETTER",
};

export const mechanicChancesAt = (level: number) =>
  Object.fromEntries(
    Object.entries(MECHANIC_RANGES).map(([key, name]) => {
      const range = LEVEL_RANGES[name];
      return [
        key,
        calculateProbability(level, {
          START: { LEVEL: range.START, PERCENTAGE: 0 },
          END: { LEVEL: range.END, PERCENTAGE: 100 },
        }),
      ];
    }),
  ) as Record<Exclude<MechanicKey, "lightning">, number>;

/** Words on a board: at least MIN, at most MAX. The first boards are kept
 *  small so a new game starts easy: level 1 exactly MIN, levels 2–3 at most
 *  EARLY_MAX (checked against every dictionary: they always fit) */
export const BOARD_WORDS = { MIN: 12, EARLY_MAX: 14, MAX: 24 } as const;

export const boardWordCount = (level: number): [number, number] =>
  level <= 1
    ? [BOARD_WORDS.MIN, BOARD_WORDS.MIN]
    : level <= 3
      ? [BOARD_WORDS.MIN, BOARD_WORDS.EARLY_MAX]
      : [BOARD_WORDS.MIN, BOARD_WORDS.MAX];

export const boardSpecAt = (level: number, language: string): BoardSpec => {
  const { WORD_LEVEL_RANGES } = getLanguageConstants(language);
  const { START, MID } = WORD_LEVEL_RANGES;

  const letterRule =
    level >= START.MIN && level <= START.MAX
      ? { combos: START.LETTERS }
      : level >= MID.MIN && level <= MID.MAX
        ? { anyOf: MID.LETTERS }
        : null;

  const isWarmup = level <= EARLY_LEVELS.WARMUP.MAX;
  const strict: BoardSpec["strict"] = isWarmup
    ? {
        minLen: EARLY_LEVELS.WARMUP.MIN_LEN,
        maxLen: EARLY_LEVELS.WARMUP.MAX_LEN,
        maxRare: 0,
        baseMustBeEasy: true,
      }
    : level <= EARLY_LEVELS.EARLY.MAX
      ? {
          maxLen: EARLY_LEVELS.EARLY.MAX_LEN,
          maxRare: EARLY_LEVELS.EARLY.MAX_RARE,
        }
      : {};

  return {
    wordLength: [4, 9],
    wordCount: boardWordCount(level),
    letterRule,
    strict,
    minEasyShare: isWarmup ? EARLY_LEVELS.WARMUP.MIN_EASY_SHARE : null,
  };
};

export const levelsToAdvanceFor = (completionPct: number): number => {
  if (completionPct === THRESHHOLD.FIVE_STAR) return LEVELS_TO_ADVANCE.FIVE_STAR;
  if (completionPct >= THRESHHOLD.THREE_STAR)
    return LEVELS_TO_ADVANCE.THREE_STAR;
  if (completionPct >= THRESHHOLD.TWO_STAR) return LEVELS_TO_ADVANCE.TWO_STAR;
  if (completionPct >= THRESHHOLD.ONE_STAR) return LEVELS_TO_ADVANCE.ONE_STAR;
  return 0;
};

/** Seconds taken after a round that wasn't perfect, by stars */
const randomSecondsToRemove = (levelsToAdvance: number, rand: number) => {
  switch (levelsToAdvance) {
    case 1:
      if (rand < 0.3) return 0;
      if (rand < 0.6) return 1;
      if (rand < 0.9) return 2;
      return 3;
    case 2:
      if (rand < 0.45) return 0;
      if (rand < 0.7) return 1;
      if (rand < 0.95) return 2;
      return 3;
    case 3:
      if (rand < 0.7) return 0;
      if (rand < 0.9) return 1;
      return 2;
    default:
      if (rand < 0.6) return 0;
      if (rand < 0.85) return 1;
      if (rand < 0.95) return 2;
      return 3;
  }
};

const infiniteMode: GameModeDefinition = {
  id: "infinite",
  difficulties: ["kids", "easy", "medium", "hard"],
  multiplayer: true,
  startTime: START_TIME,
  levelConfig(level: number, ctx: LevelContext): LevelConfig {
    return {
      objectivePct: THRESHHOLD.ONE_STAR,
      showLettersPct: calculateProbability(level, SHOW_LETTERS_RANGE),
      mechanicChances: mechanicChancesAt(level),
      board: boardSpecAt(level, ctx.language),
      shuffleIntervalMs: SHUFFLE_INTERVAL,
    };
  },
  levelsToAdvance: levelsToAdvanceFor,
  secondsAfterRound(
    { levelsToAdvance, isPerfect, gameTime }: RoundTimeInput,
    rand = Math.random(),
  ) {
    if (isPerfect) return 1;
    const seconds = randomSecondsToRemove(levelsToAdvance, rand);
    // Never below 5 s
    return seconds > 0 && gameTime - seconds > 5 ? -seconds : 0;
  },
  generatesMechanics: true,
  singleRound: false,
  endsOnGoal: false,
  ranking: "rooms",
};

export default infiniteMode;
