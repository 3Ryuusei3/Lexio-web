/**
 * INFINITO arcade: what a round does to the run (points, lives, era end,
 * the seconds of the next round and the perfect prize's hints). Pure, so it can be tested;
 * the game keeps it in useArcadeStore.
 */
import {
  eraOf,
  isThreshold,
  newChallengeOrder,
  ERA_END_SECONDS,
  levelCost,
  payClock,
} from "./eras";
import type { MechanicKey } from "../types";
import type { WordScores } from "../../types/WordScore";
import { eraPoints, roundScore, type RoundScore } from "./scoring";
import { NO_ERA_EFFECTS, type EraEffects } from "./eraRules";

/** One round of the era (the era's end breaks them down) */
export interface EraRound {
  level: number;
  passed: boolean;
  isPerfect: boolean;
  completionPct: number;
  /** Where its points came from */
  score: RoundScore;
  /** Failed, but the era's RED let it be played again */
  net?: boolean;
}

export interface EraStats {
  /** Rounds of the era at 90 % or more */
  roundsAt90: number;
  lifeUsed: boolean;
  /** The era's RED has saved a level already */
  netUsed: boolean;
  /** Seconds the era's rounds took away (positive) */
  secondsLost: number;
  rounds: EraRound[];
}

/** Where the game's points came from (the end screen's breakdown) */
export interface RunTotals {
  letters: number;
  levels: number;
  challenges: number;
  speed: number;
  quality: number;
  thresholds: number;
  eras: number;
  /** The perfect prizes */
  perfect?: number;
  words: number;
}

const NO_TOTALS: RunTotals = {
  letters: 0,
  levels: 0,
  challenges: 0,
  speed: 0,
  quality: 0,
  thresholds: 0,
  eras: 0,
  perfect: 0,
  words: 0,
};

/** A finished era, for the game's end: its levels' points and its prize */
export interface EraSum {
  era: number;
  /** Levels played (a repeated one counts twice) */
  levels: number;
  /** What its levels gave */
  rounds: number;
  /** Its prize (PUNTOS DE ERA) */
  points: number;
}

export interface ArcadeRun {
  score: number;
  /** The eras finished so far, in order */
  eras: EraSum[];
  totals: RunTotals;
  lives: number;
  era: EraStats;
  livesUsed: number;
  /** The last level got the perfect prize: the next one begins with some
   *  word starts (as many as its board says: perfectHintsFor) */
  perfectNext?: boolean;
  /** The order this game meets the challenges in */
  order: MechanicKey[];
  /** The infinite era's rules are drawn from it (see ./eraRules) */
  ruleSeed: number;
  /** The levels passed with every word found (their star on the map; games
   *  from before don't have it) */
  perfectLevels?: number[];
  /** HIPER LEXIO already came in this game (once a game) */
  hyperUsed?: boolean;
}

export interface RoundResultInput {
  /** Seconds the round had (a group's clock is shorter; missing: the
   *  game's time and the era's) */
  roundTime?: number;
  level: number;
  letterPoints: number;
  lexioExtra: number;
  goldExtra?: number;
  /** Of the letters' points, what the golden word's ×2 added */
  goldenExtra?: number;
  mechanics: number;
  secondsLeft: number;
  completionPct: number;
  passed: boolean;
  isPerfect: boolean;
  /** Seconds the round started with */
  gameTime: number;
  /** The board's longest word (one of them) was found (RELOJ VORAZ) */
  longestFound?: boolean;
  /** The round's goal in points (the screens show what was missing) */
  goalPoints?: number;
  /** Words found (the screens show it) */
  wordsFound?: number;
  /** What the level's era rules change (none: as always) */
  effects?: EraEffects;
  /** What each word found gave (the points screen says it) */
  wordScores?: WordScores;
}

export interface EraEnd {
  era: number;
  points: number;
  seconds: number;
  lifeGained: boolean;
  /** How the era went (its prize's lines) */
  roundsAt90: number;
  lifeUsed: boolean;
  /** Its rounds, in order (a failed one with a life too) */
  rounds: EraRound[];
}

export interface RoundOutcome {
  level: number;
  passed: boolean;
  /** Failed with a life (or the era's RED): the same level again */
  repeat: boolean;
  /** The era's RED saved it (no life spent) */
  netUsed: boolean;
  gameOver: boolean;
  completionPct: number;
  points: RoundScore;
  /** It got the perfect prize (all found, or PERFECTO PREMIADO's 90 %) */
  perfectPrize: boolean;
  /** RELOJ A SALVO kept the level's seconds */
  clockSaved: boolean;
  eraEnd: EraEnd | null;
  /** What the round itself cost (negative) */
  roundSeconds: number;
  /** What the clock moves for the next round (whole seconds) */
  seconds: number;
  /** Points this round added to the score (round + era) */
  gained: number;
  /** What the round was (the screens between rounds show it) */
  letterPoints: number;
  mechanics: number;
  secondsLeft: number;
  /** Seconds the round had */
  roundTime: number;
  goalPoints: number;
  wordsFound: number;
  /** What each word found gave (rounds from before don't have it) */
  wordScores?: WordScores;
  /** The score before and after this round */
  scoreBefore: number;
  scoreAfter: number;
}

const NEW_ERA: EraStats = {
  roundsAt90: 0,
  lifeUsed: false,
  netUsed: false,
  secondsLost: 0,
  rounds: [],
};

export const newRun = (rand: () => number = Math.random): ArcadeRun => ({
  score: 0,
  eras: [],
  totals: { ...NO_TOTALS },
  lives: 0,
  era: { ...NEW_ERA },
  livesUsed: 0,
  order: newChallengeOrder(rand),
  ruleSeed: Math.floor(rand() * 2147483647),
});

/** A round that gives nothing (a level that will be played again) */
export const zeroScore = (): RoundScore => ({
  letters: 0,
  lexio: 0,
  gold: 0,
  level: 0,
  challenges: 0,
  speed: 0,
  quality: 0,
  challenge: 0,
  threshold: 0,
  perfect: 0,
  total: 0,
});

/** What failing the round would bring: a life spent or the end of the run
 *  (the RED is gone: safetyNet is always off) */
export function failFate(run: ArcadeRun): "life" | "over" {
  return run.lives > 0 ? "life" : "over";
}

export function settleRound(
  run: ArcadeRun,
  r: RoundResultInput,
): { run: ArcadeRun; outcome: RoundOutcome } {
  const threshold = isThreshold(r.level);
  const fx = r.effects ?? NO_ERA_EFFECTS;
  // The round's clock (RELOJ GENEROSO's seconds too)
  const roundClock = r.roundTime ?? r.gameTime + fx.extraSeconds;
  // RED: the era's first failed level again, before spending a life
  const netSaves = !r.passed && fx.safetyNet && !run.era.netUsed;
  const failedWithLife = !r.passed && !netSaves && run.lives > 0;
  const gameOver = !r.passed && !netSaves && !failedWithLife;
  // The perfect prize: all found, or PERFECTO PREMIADO's 90 %
  const perfectPrize =
    r.passed && (r.isPerfect || (fx.spareFromPct > 0 && r.completionPct >= fx.spareFromPct));
  // A level played again (a life spent or the RED) scores nothing: only
  // the try that passes it counts
  const scored = roundScore({
      level: r.level,
      letterPoints: r.letterPoints,
      lexioExtra: r.lexioExtra,
      goldExtra: r.goldExtra,
      mechanics: r.mechanics,
      // SIN PROPINA: the time left gives nothing
      secondsLeft: fx.noSpeed ? 0 : r.secondsLeft,
      roundSeconds: roundClock,
      completionPct: r.completionPct,
      challengePoints: 0,
      threshold,
      passed: r.passed,
      goldenExtra: r.goldenExtra,
      perfectPrize,
  });
  const points: RoundScore = failedWithLife || netSaves ? zeroScore() : scored;
  // The clock: what the level costs (perfect ones too: December 2026),
  // RELOJ VORAZ's second without the longest word (from era 3) and the
  // era's end. RELOJ A SALVO: at 90 % or more, nothing
  const clockSaved = r.passed && fx.safeClockPct > 0 && r.completionPct >= fx.safeClockPct;
  const roundCost =
    gameOver || clockSaved
      ? 0
      : levelCost(fx.roundLoss) + (r.longestFound || r.isPerfect ? 0 : fx.longWordLoss);
  const eraCost = r.passed && threshold && !clockSaved ? ERA_END_SECONDS : 0;
  const paid = payClock(r.gameTime, roundCost + eraCost);
  const era: EraStats = {
    roundsAt90: run.era.roundsAt90 + (r.passed && r.completionPct >= 90 ? 1 : 0),
    lifeUsed: run.era.lifeUsed || failedWithLife,
    netUsed: run.era.netUsed || netSaves,
    secondsLost: run.era.secondsLost + roundCost,
    rounds: run.era.rounds,
  };
  const lives = failedWithLife ? run.lives - 1 : run.lives;
  era.rounds = [
    ...run.era.rounds,
    {
      level: r.level,
      passed: r.passed,
      isPerfect: r.isPerfect,
      completionPct: r.completionPct,
      score: points,
      ...(netSaves ? { net: true } : {}),
    },
  ];

  let eraEnd: EraEnd | null = null;
  let nextEra = era;
  if (r.passed && threshold) {
    const n = eraOf(r.level);
    const seconds = 0 - eraCost;
    eraEnd = {
      era: n,
      points: eraPoints(n),
      seconds,
      // (no era gives one now; older eras' ends kept it)
      lifeGained: false,
      roundsAt90: era.roundsAt90,
      lifeUsed: era.lifeUsed,
      rounds: era.rounds,
    };
    nextEra = { ...NEW_ERA };
  }

  const gained = points.total + (eraEnd?.points ?? 0);
  const tt = run.totals;
  const totals: RunTotals = {
    letters: tt.letters + points.letters,
    levels: tt.levels + points.level,
    challenges: tt.challenges + points.challenges,
    speed: tt.speed + points.speed,
    quality: tt.quality + points.quality,
    thresholds: tt.thresholds + points.threshold,
    eras: tt.eras + (eraEnd?.points ?? 0),
    perfect: (tt.perfect ?? 0) + (points.perfect ?? 0),
    words: tt.words + (r.wordsFound ?? 0),
  };
  return {
    run: {
      score: run.score + gained,
      eras: eraEnd
        ? [
            ...run.eras,
            {
              era: eraEnd.era,
              levels: eraEnd.rounds.length,
              rounds: eraEnd.rounds.reduce((n, x) => n + x.score.total, 0),
              points: eraEnd.points,
            },
          ]
        : run.eras,
      totals,
      lives,
      era: nextEra,
      livesUsed: run.livesUsed + (failedWithLife ? 1 : 0),
      order: run.order,
      ruleSeed: run.ruleSeed,
      hyperUsed: run.hyperUsed,
      perfectLevels:
        r.passed && r.isPerfect ? [...(run.perfectLevels ?? []), r.level] : run.perfectLevels,
      // (how many word starts: the next level's board says, perfectHintsFor)
      perfectNext: perfectPrize,
    },
    outcome: {
      level: r.level,
      passed: r.passed,
      repeat: failedWithLife || netSaves,
      netUsed: netSaves,
      gameOver,
      completionPct: r.completionPct,
      points,
      perfectPrize,
      clockSaved,
      eraEnd,
      roundSeconds: 0 - roundCost,
      seconds: paid,
      gained,
      letterPoints: r.letterPoints,
      mechanics: r.mechanics,
      secondsLeft: r.secondsLeft,
      roundTime: roundClock,
      goalPoints: r.goalPoints ?? 0,
      wordsFound: r.wordsFound ?? 0,
      ...(r.wordScores ? { wordScores: r.wordScores } : {}),
      scoreBefore: run.score,
      scoreAfter: run.score + gained,
    },
  };
}
