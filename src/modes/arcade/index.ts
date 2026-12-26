/**
 * INFINITO arcade: the new infinite mode (the old one stays as CLÁSICO, id
 * "infinite"). One level per round, eras of 3 levels with new challenges, a goal that grows one point per level, points per round (a golden word
 * ×2 on every board), the LEXIO bar and lives; every era rules for and
 * against. Rules: ./eras, ./scoring, ./lexio, ./eraRules. Saved in
 * run_scores.
 */
import { SHOW_LETTERS_RANGE, SHUFFLE_INTERVAL } from "../../constant";
import Mechanics from "../../types/Mechanics";
import { calculateProbability } from "../../utils";
import { boardSpecAt } from "../infinite";
import { GROUP_GOAL_MAX, currentGroupGoalDelta, groupSize, groupTimeFactor } from "../groupGoal";
import type { BoardSpec, GameModeDefinition, LevelConfig, LevelContext, MechanicKey } from "../types";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import {
  START_TIME,
  drawArcadeMechanics,
  eraOf,
  goalPct,
  isThreshold,
  secondsAfterRound,
} from "./eras";
import { eraEffectsFor, rulesKeyFor, type EraEffects, type RulesKey } from "./eraRules";

/** Where this game's era rules come from (rooms: the room's code) */
export const arcadeRulesKey = (): RulesKey => {
  const { players, roomCode } = useGameStore.getState();
  return rulesKeyFor(players === "multi", roomCode, useArcadeStore.getState().run.ruleSeed);
};

/** What the era of this level changes */
export const arcadeEraEffects = (level: number): EraEffects =>
  eraEffectsFor(eraOf(level), arcadeRulesKey());

/** A level's clock: the game's time (a group has a little less:
 *  ../groupGoal) and what its era adds (RELOJ GENEROSO) */
export const arcadeRoundTime = (
  level: number,
  gameTime: number,
  fx: EraEffects = arcadeEraEffects(level),
  players: number = groupSize(),
) => Math.round(gameTime * groupTimeFactor(players)) + fx.extraSeconds;

/** The goal with the era's rules (MIRA BAJA, UMBRAL ALTO) and how many
 *  play (alone a little lower, three or more higher: ../groupGoal) */
export const arcadeObjectivePct = (
  level: number,
  fx: EraEffects = arcadeEraEffects(level),
  groupDelta: number = currentGroupGoalDelta(),
) => {
  const goal = goalPct(level, fx.goalDelta, fx.thresholdExtra) + groupDelta;
  return groupDelta > 0 ? Math.min(GROUP_GOAL_MAX, goal) : goal;
};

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
  difficulties: ["kids", "easy", "medium", "hard"],
  multiplayer: true,
  startTime: START_TIME,
  levelConfig(level: number, ctx: LevelContext): LevelConfig {
    const fx = arcadeEraEffects(level);
    return {
      objectivePct: arcadeObjectivePct(level, fx),
      // RETOS TERCOS: the letters show later (with half the usual time left)
      showLettersPct: fx.noReveal
        ? 0
        : calculateProbability(level, SHOW_LETTERS_RANGE) * (fx.lateReveal ? 0.5 : 1),
      // Drawn by drawMechanics (exact counts)
      mechanicChances: {},
      board: arcadeBoardSpec(level, ctx.language),
      // BARAJADO NERVIOSO
      shuffleIntervalMs: fx.shuffleMs ?? SHUFFLE_INTERVAL,
    };
  },
  // One level per round, never more
  levelsToAdvance: (pct) => (pct > 0 ? 1 : 0),
  // Settled at the end of the round (round + era end, see ./run); without
  // it (rooms' players), the round alone
  secondsAfterRound: ({ gameTime }) =>
    useArcadeStore.getState().last?.seconds ?? secondsAfterRound(gameTime),
  generatesMechanics: true,
  // (in the order this game meets them)
  drawMechanics: (level, previous, rand) =>
    mechanicsFrom(
      drawArcadeMechanics(level, activeMechanics(previous), rand, useArcadeStore.getState().run.order),
    ),
  singleRound: false,
  // The player ends the round (TERMINAR) once the goal is reached
  endsOnGoal: false,
  ranking: "run_scores",
};

export default arcadeMode;
