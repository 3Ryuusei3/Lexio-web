import type Difficulty from "../../types/Difficulty";
import type { EventTier } from "../../store/useBabelStore";
import { bossLifeLeft } from "./eventRewards";
import { groupGoalDelta } from "../groupGoal";
import {
  computeEffects,
  floorEffects,
  type OwnedCard,
} from "./cards";
import {
  BOSS_FLOOR,
  eliteGoalFactor,
  ELITE_TIME,
  fateSet,
  floorBoard,
  floorObjective,
  floorSpec,
  floorTime,
  tideDelta,
} from "./floors";

/** What the next floor depends on, besides the floor itself */
export interface NextFloorContext {
  difficulty: Difficulty;
  /** How many play (the goal and the clock) */
  groupSize: number;
  cards: OwnedCard[];
  extraTime: number;
  carriedSeconds: number;
  tide: number;
  /** Paraguas: no challenges but the pacts' */
  umbrella: boolean;
  /** Talón de Aquiles (event): the boss with less life */
  bossWeak: boolean;
  /** …and by how much */
  eventTier?: EventTier;
}

/** A floor's numbers with the cards in hand, normal or elite */
export const nextFloorNumbers = (floor: number, ctx: NextFloorContext, elite = false) => {
  // (Tijeras: some pacts only on odd floors)
  const e = floorEffects(computeEffects(ctx.cards), floor);
  const isBoss = floor >= BOSS_FLOOR;
  const group = groupGoalDelta(ctx.groupSize);
  const { minLen = 0, maxLen = 0 } = floorBoard(floor, e).strict ?? {};
  // Destino (a set chosen): exactly those challenges
  const fateExact = !!e.fatePick && !e.fateReject ? fateSet(e.fatePick).length : null;
  const [cMin, cMax] = floorSpec(floor, ctx.difficulty).challenges.map((n) =>
    // (an elite has its boss's power instead of one challenge more ·
    // an old run's Destino: the challenge chosen always comes)
    ctx.umbrella
      ? 0
      : fateExact !== null
        ? fateExact
        : Math.max(e.fatePick ? 1 : 0, Math.min(3, Math.max(0, n - e.shield))),
  );
  const forced = e.forceMechanics.length;
  const goalPct = floorObjective(floor, ctx.difficulty, e, group + tideDelta(e, ctx.tide));
  return {
    e,
    isBoss,
    minLen,
    maxLen,
    goal: Math.round(goalPct * (elite ? eliteGoalFactor(goalPct, ctx.groupSize) : 1)),
    life: Math.round(floorObjective(floor, ctx.difficulty, e, group) * (ctx.bossWeak ? bossLifeLeft(ctx.eventTier) : 1)),
    time: Math.round(
      floorTime(floor, ctx.difficulty, e, ctx.carriedSeconds + ctx.extraTime, ctx.groupSize) *
        (elite ? ELITE_TIME : 1),
    ),
    challenges:
      cMax + forced === 0
        ? "0"
        : cMin === cMax
          ? `${cMin + forced}`
          : `${cMin + forced}–${cMax + forced}`,
  };
};
