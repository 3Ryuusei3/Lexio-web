/**
 * FIESTA: party games for a room with a main screen. The rounds of the
 * infinite mode aren't used (the party has its own flow, see ./engine), but
 * the room still needs a mode definition: it borrows infinite's level 1 so
 * the waiting room can prepare its usual board.
 */
import infiniteMode from "../infinite";
import type { GameModeDefinition } from "../types";

const fiestaMode: GameModeDefinition = {
  ...infiniteMode,
  id: "fiesta",
  // No difficulty to choose: boards from the common words, and any word of
  // the full dictionary counts (see ./controller)
  difficulties: ["easy"],
  multiplayer: true,
  levelConfig: (_level, ctx) => infiniteMode.levelConfig(1, ctx),
  secondsAfterRound: undefined,
  generatesMechanics: false,
  singleRound: true,
  ranking: "run_scores",
};

export default fiestaMode;
