/**
 * Daily challenge: one round, the same board for everyone (./board: its
 * letters in every order, its marked tiles, its golden word and its hints
 * come with it). Played with the challenge's own difficulty; in the
 * database it is still saved as the difficulty "daily" (dbDifficulty).
 */
import infiniteMode from "../infinite";
import type { GameModeDefinition } from "../types";

/** The challenges show what they hide with this share of the time left */
export const DAILY_SHOW_LETTERS_PCT = 50;

const dailyMode: GameModeDefinition = {
  ...infiniteMode,
  id: "daily",
  difficulties: ["easy", "medium", "hard"],
  levelConfig: (level, ctx) => ({
    ...infiniteMode.levelConfig(level, ctx),
    showLettersPct: DAILY_SHOW_LETTERS_PCT,
  }),
  secondsAfterRound: undefined,
  generatesMechanics: false,
  singleRound: true,
  ranking: "daily",
};

export default dailyMode;
