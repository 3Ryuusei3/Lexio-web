/**
 * BABEL: a 10-floor tower. Each floor is passed by reaching its goal; then
 * one of three cards is picked; shops after floors 5 and 9; floor 10 is the
 * boss. Solo for now (rooms in phase 2).
 */
import { SHOW_LETTERS_RANGE } from "../../constant";
import type { GameModeDefinition, LevelConfig, LevelContext } from "../types";
import { BASE_EFFECTS, floorEffects } from "./cards";
import {
  BONUS_FLOOR_OBJECTIVE,
  BOSS_FLOOR,
  floorBoard,
  floorObjective,
  floorSpec,
  tideDelta,
} from "./floors";
import useBabelStore from "../../store/useBabelStore";
import { currentGroupGoalDelta } from "../groupGoal";

const SHUFFLE_MS = 10000;

/** Talón de Aquiles (event): the boss's life −20 % */
const bossObjective = (level: number, objective: number) =>
  level >= BOSS_FLOOR && useBabelStore.getState().bossWeak
    ? Math.round(objective * 0.8)
    : objective;

const babelMode: GameModeDefinition = {
  id: "babel",
  difficulties: ["kids", "easy", "medium", "hard"],
  multiplayer: false,
  // Each floor sets its own time (see controller.prepareFloor)
  startTime: floorSpec(1, "easy").time,
  levelConfig(level: number, ctx: LevelContext): LevelConfig {
    // (Tijeras: some pacts only on odd floors)
    const e = floorEffects(ctx.effects ?? BASE_EFFECTS, level);
    const spec = floorSpec(level, ctx.difficulty);
    return {
      // The event's extra floor: an easy goal
      objectivePct: useBabelStore.getState().bonusFloor
        ? BONUS_FLOOR_OBJECTIVE
        : bossObjective(level, floorObjective(
              level,
              ctx.difficulty,
              e,
              currentGroupGoalDelta() + tideDelta(e, useBabelStore.getState().tide),
            )),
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
