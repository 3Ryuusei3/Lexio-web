/**
 * SPRINT: one clock of 2 min 30 s for the whole game and as many levels as
 * fit in it, alone or in a room (COOPERATIVO / VERSUS). Its rules are in
 * ./engine and it has its own screens; the room still needs a mode
 * definition to prepare its usual board, so it borrows infinite's level 1.
 */
import infiniteMode from "../infinite";
import type { GameModeDefinition } from "../types";
import { SPRINT_MS } from "./engine";

const sprintMode: GameModeDefinition = {
  ...infiniteMode,
  id: "sprint",
  startTime: SPRINT_MS / 1000,
  levelConfig: (_level, ctx) => infiniteMode.levelConfig(1, ctx),
  secondsAfterRound: undefined,
  generatesMechanics: false,
  singleRound: true,
  ranking: "run_scores",
};

export default sprintMode;
