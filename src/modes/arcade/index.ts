/**
 * INFINITO arcade: the new infinite mode (the old one stays as CLÁSICO, id
 * "infinite"). One level per round, eras of 3 levels with new challenges, a goal that grows one point per level, points per round with a
 * streak multiplier, the LEXIO bar and lives. Rules: ./eras, ./scoring,
 * ./lexio. Saved in run_scores.
 */
import { SHOW_LETTERS_RANGE, SHUFFLE_INTERVAL } from "../../constant";
import Mechanics from "../../types/Mechanics";
import { calculateProbability } from "../../utils";
import { boardSpecAt } from "../infinite";
import type { BoardSpec, GameModeDefinition, LevelConfig, LevelContext, MechanicKey } from "../types";
import useArcadeStore from "../../store/useArcadeStore";
import {
  START_TIME,
  drawArcadeMechanics,
  eraOf,
  isThreshold,
  objectivePct,
  secondsAfterRound,
} from "./eras";

export const NO_MECHANICS: Mechanics = {
  dark: false,
  fake: false,
  hidden: false,
  first: false,
  still: false,
  mirrored: false,
  lightning: false,
};

export const mechanicsFrom = (keys: MechanicKey[]): Mechanics =>
  keys.reduce((m, k) => ({ ...m, [k]: true }), { ...NO_MECHANICS });

export const activeMechanics = (m: Mechanics): MechanicKey[] =>
  (Object.keys(m) as MechanicKey[]).filter((k) => m[k]);

/** The board word's length at thresholds: 8 letters up to era 3, then 9
 *  (the warm-up's threshold is like its other levels) */
export const THRESHOLD_LEN = (era: number) => (era <= 3 ? 8 : 9);

/** The threshold level asks for a long board word */
export const arcadeBoardSpec = (level: number, language: string): BoardSpec => {
  const spec = boardSpecAt(level, language);
  const era = eraOf(level);
  if (!isThreshold(level) || era === 1) return spec;
  const len = THRESHOLD_LEN(era);
  return {
    ...spec,
    strict: { ...spec.strict, minLen: len, maxLen: len },
  };
};

const arcadeMode: GameModeDefinition = {
  id: "arcade",
  difficulties: ["easy", "medium", "hard"],
  multiplayer: true,
  startTime: START_TIME,
  levelConfig(level: number, ctx: LevelContext): LevelConfig {
    return {
      objectivePct: objectivePct(level),
      showLettersPct: calculateProbability(level, SHOW_LETTERS_RANGE),
      // Drawn by drawMechanics (exact counts)
      mechanicChances: {},
      board: arcadeBoardSpec(level, ctx.language),
      shuffleIntervalMs: SHUFFLE_INTERVAL,
    };
  },
  // One level per round, never more
  levelsToAdvance: (pct) => (pct > 0 ? 1 : 0),
  // Settled at the end of the round (round + era end, see ./run); without
  // it (rooms' players), the round alone
  secondsAfterRound: ({ isPerfect, gameTime }) =>
    useArcadeStore.getState().last?.seconds ?? secondsAfterRound(isPerfect, gameTime),
  generatesMechanics: true,
  drawMechanics: (level, previous, rand) =>
    mechanicsFrom(drawArcadeMechanics(level, activeMechanics(previous), rand)),
  singleRound: false,
  // The player ends the round (TERMINAR) once the goal is reached
  endsOnGoal: false,
  ranking: "run_scores",
};

export default arcadeMode;
