/**
 * BABEL: a 10-floor tower. Each floor is passed by reaching its goal; then
 * one of three cards is picked; shops after floors 5 and 9; floor 10 is the
 * boss. Solo for now (rooms in phase 2).
 */
import { SHOW_LETTERS_RANGE } from "../../constant";
import type { GameModeDefinition, LevelConfig, LevelContext } from "../types";
import { BASE_EFFECTS } from "./cards";
import { floorBoard, floorObjective, floorSpec } from "./floors";

const SHUFFLE_MS = 10000;

const babelMode: GameModeDefinition = {
  id: "babel",
  difficulties: ["easy", "medium", "hard"],
  multiplayer: false,
  // Each floor sets its own time (see controller.prepareFloor)
  startTime: floorSpec(1, "easy").time,
  levelConfig(level: number, ctx: LevelContext): LevelConfig {
    const e = ctx.effects ?? BASE_EFFECTS;
    const spec = floorSpec(level, ctx.difficulty);
    return {
      objectivePct: floorObjective(level, ctx.difficulty, e),
      showLettersPct: Math.min(
        SHOW_LETTERS_RANGE.START.PERCENTAGE + 30,
        spec.showLettersPct + e.revealBonusPct,
      ),
      // Drawn by the controller for each floor (exact counts, not chances)
      mechanicChances: {
        dark: 0,
        fake: 0,
        hidden: 0,
        first: 0,
        still: 0,
        mirrored: 0,
      },
      board: floorBoard(level, e),
      // Static (pact): letters never shuffle
      shuffleIntervalMs: e.noShuffle ? 1e9 : SHUFFLE_MS,
    };
  },
  // Floors go one by one
  levelsToAdvance: (pct) => (pct > 0 ? 1 : 0),
  generatesMechanics: false,
  singleRound: false,
  endsOnGoal: true,
  ranking: "run_scores",
};

export default babelMode;
