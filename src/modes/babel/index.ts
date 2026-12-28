/**
 * BABEL: a 10-floor tower. Each floor is passed by reaching its goal; then
 * one of four cards is picked; shops after floors 3 and 9; floor 10 is the
 * boss. Solo for now (rooms in phase 2).
 */
import type { GameModeDefinition, LevelConfig, LevelContext } from "../types";
import { BASE_EFFECTS, floorEffects } from "./cards";
import {
  BONUS_FLOOR_OBJECTIVE,
  BOSS_FLOOR,
  floorBoard,
  floorObjective,
  floorSpec,
  revealPct,
  tideDelta,
} from "./floors";
import useBabelStore from "../../store/useBabelStore";
import { bossLifeLeft } from "./eventRewards";
import { currentGroupGoalDelta } from "../groupGoal";

const SHUFFLE_MS = 10000;

/** Talón de Aquiles (event): the boss with less life */
const bossObjective = (level: number, objective: number) => {
  const { bossWeak, eventTier } = useBabelStore.getState();
  return level >= BOSS_FLOOR && bossWeak ? Math.round(objective * bossLifeLeft(eventTier)) : objective;
};

const babelMode: GameModeDefinition = {
  id: "babel",
  difficulties: ["kids", "easy", "medium", "hard"],
  multiplayer: false,
  // Each floor sets its own time (see controller.prepareFloor)
  startTime: floorSpec(1, "easy").time,
  levelConfig(level: number, ctx: LevelContext): LevelConfig {
    // (Tijeras: some pacts only on odd floors)
    const e = floorEffects(ctx.effects ?? BASE_EFFECTS, level);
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
      showLettersPct: revealPct(level, ctx.difficulty, e),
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
