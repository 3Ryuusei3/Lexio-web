/**
 * INFINITO arcade: what a round does to the run (points, streak, lives,
 * era end and the seconds of the next round). Pure, so it can be tested;
 * the game keeps it in useArcadeStore.
 */
import {
  eraEndSeconds,
  eraOf,
  isThreshold,
  livesAfterEra,
  secondsAfterRound,
} from "./eras";
import { eraPoints, nextRacha, roundScore, type RoundScore } from "./scoring";

export interface EraStats {
  /** Rounds of the era at 90 % or more */
  roundsAt90: number;
  lifeUsed: boolean;
  /** Seconds the era's rounds took away (positive) */
  secondsLost: number;
}

export interface ArcadeRun {
  score: number;
  racha: number;
  lives: number;
  era: EraStats;
  /** Best streak of the game (details of the saved score) */
  bestRacha: number;
  livesUsed: number;
}

export interface RoundResultInput {
  level: number;
  letterPoints: number;
  lexioExtra: number;
  mechanics: number;
  secondsLeft: number;
  completionPct: number;
  passed: boolean;
  isPerfect: boolean;
  /** Seconds the round started with */
  gameTime: number;
}

export interface EraEnd {
  era: number;
  points: number;
  seconds: number;
  lifeGained: boolean;
}

export interface RoundOutcome {
  level: number;
  passed: boolean;
  /** Failed with a life: the same level again */
  repeat: boolean;
  gameOver: boolean;
  completionPct: number;
  points: RoundScore;
  /** Racha before (applied to this round) and after */
  rachaBefore: number;
  rachaAfter: number;
  eraEnd: EraEnd | null;
  /** Seconds of the round itself (negative: taken away) */
  roundSeconds: number;
  /** Everything added to the clock for the next round */
  seconds: number;
  /** Points this round added to the score (round + era) */
  gained: number;
}

const NEW_ERA: EraStats = { roundsAt90: 0, lifeUsed: false, secondsLost: 0 };

export const newRun = (): ArcadeRun => ({
  score: 0,
  racha: 1,
  lives: 0,
  era: { ...NEW_ERA },
  bestRacha: 1,
  livesUsed: 0,
});

export function settleRound(
  run: ArcadeRun,
  r: RoundResultInput,
): { run: ArcadeRun; outcome: RoundOutcome } {
  const threshold = isThreshold(r.level);
  const points = roundScore(
    {
      level: r.level,
      letterPoints: r.letterPoints,
      lexioExtra: r.lexioExtra,
      mechanics: r.mechanics,
      secondsLeft: r.secondsLeft,
      completionPct: r.completionPct,
      challengePoints: 0,
      threshold,
      passed: r.passed,
    },
    run.racha,
  );

  const failedWithLife = !r.passed && run.lives > 0;
  const gameOver = !r.passed && !failedWithLife;
  const roundSeconds = gameOver ? 0 : secondsAfterRound(r.isPerfect, r.gameTime);
  const era: EraStats = {
    roundsAt90: run.era.roundsAt90 + (r.passed && r.completionPct >= 90 ? 1 : 0),
    lifeUsed: run.era.lifeUsed || failedWithLife,
    secondsLost: run.era.secondsLost - roundSeconds,
  };
  let lives = failedWithLife ? run.lives - 1 : run.lives;
  const racha = gameOver
    ? run.racha
    : nextRacha(run.racha, r.completionPct, failedWithLife);

  let eraEnd: EraEnd | null = null;
  let nextEra = era;
  if (r.passed && threshold) {
    const n = eraOf(r.level);
    const seconds = eraEndSeconds({
      roundsAt90: era.roundsAt90,
      lifeUsed: era.lifeUsed,
      secondsLostInRounds: era.secondsLost,
      gameTime: r.gameTime + roundSeconds,
    });
    const after = livesAfterEra(n, lives);
    eraEnd = { era: n, points: eraPoints(n), seconds, lifeGained: after > lives };
    lives = after;
    nextEra = { ...NEW_ERA };
  }

  const gained = points.total + (eraEnd?.points ?? 0);
  return {
    run: {
      score: run.score + gained,
      racha,
      lives,
      era: nextEra,
      bestRacha: Math.max(run.bestRacha, racha),
      livesUsed: run.livesUsed + (failedWithLife ? 1 : 0),
    },
    outcome: {
      level: r.level,
      passed: r.passed,
      repeat: failedWithLife,
      gameOver,
      completionPct: r.completionPct,
      points,
      rachaBefore: run.racha,
      rachaAfter: racha,
      eraEnd,
      roundSeconds,
      seconds: roundSeconds + (eraEnd?.seconds ?? 0),
      gained,
    },
  };
}
