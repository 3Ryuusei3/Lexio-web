/**
 * Daily challenge: one round with the day's word and challenges (they come
 * from the challenge, not drawn by level). Same goal and reveal as infinite.
 * Played with the challenge's own difficulty (its word list); in the
 * database it is still saved as the difficulty "daily" (dbDifficulty).
 */
import infiniteMode from "./infinite";
import type { GameModeDefinition } from "./types";

const dailyMode: GameModeDefinition = {
  ...infiniteMode,
  id: "daily",
  difficulties: ["easy", "medium", "hard"],
  secondsAfterRound: undefined,
  generatesMechanics: false,
  singleRound: true,
  ranking: "daily",
};

export default dailyMode;
