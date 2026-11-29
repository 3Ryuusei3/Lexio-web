/**
 * Daily challenge: one round with the day's word and challenges (they come
 * from the challenge, not drawn by level). Same goal and reveal as infinite.
 * In the database it is still the difficulty "daily".
 */
import infiniteMode from "./infinite";
import type { GameModeDefinition } from "./types";

const dailyMode: GameModeDefinition = {
  ...infiniteMode,
  id: "daily",
  difficulties: ["daily"],
  secondsAfterRound: undefined,
  generatesMechanics: false,
  singleRound: true,
  ranking: "daily",
};

export default dailyMode;
