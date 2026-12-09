/**
 * INFINITO arcade: points of a round (the BABEL-like calculator) and the
 * streak multiplier between rounds.
 */
export const POINTS_PER_LEVEL = 10;
/** Each active challenge adds this share of the letters' points */
export const CHALLENGE_SHARE = 0.15;
/**
 * Speed weighs like the letters: the letters' points times the share of the
 * round's time left (ending at once would double them; at the bell, 0).
 * Only if the round was passed.
 */
export const speedPoints = (letterPoints: number, secondsLeft: number, roundSeconds: number) =>
  roundSeconds > 0
    ? Math.round(letterPoints * Math.min(1, Math.max(0, secondsLeft) / roundSeconds))
    : 0;
/** Quality: % of the board found → bonus (highest first) */
export const QUALITY_BONUS: [number, number][] = [
  [100, 150],
  [90, 60],
  [70, 25],
];
export const THRESHOLD_POINTS = 100;
export const ERA_POINTS = 50;

/**
 * RACHA: levels in a row reaching the goal on time, with 40 % of the round's
 * clock still left (the mark on the clock). On time +1, perfect +2, the long
 * word of a threshold +1 more; late −1; a life spent, back to 0. The
 * multiplier goes by steps (RACHA_TIERS).
 */
/** % of the round's time still left when the goal is reached: on time
 *  (calibrated with scripts/sim-arcade.ts: an expert ends at ×2, a good
 *  player gets there one game in ten) */
export const ON_TIME_PCT = 40;
export const STREAK_ON_TIME = 1;
export const STREAK_PERFECT = 2;
export const STREAK_LONG_WORD = 1;
export const STREAK_LATE = -1;
/** [levels in a row, multiplier], highest first */
export const RACHA_TIERS: [number, number][] = [
  [9, 2],
  [6, 1.5],
  [3, 1.25],
];
export const RACHA_MAX = RACHA_TIERS[0][1];

/** The streak's multiplier */
export const rachaMultiplier = (streak: number) =>
  RACHA_TIERS.find(([n]) => streak >= n)?.[1] ?? 1;

/** The next step up (null: at the top) */
export const nextRachaTier = (streak: number): [number, number] | null =>
  [...RACHA_TIERS].reverse().find(([n]) => n > streak) ?? null;

export interface StreakRound {
  passed: boolean;
  /** Goal reached with ON_TIME_PCT of the time left or more */
  onTime: boolean;
  isPerfect: boolean;
  /** A life was spent (back to 0) */
  lifeUsed: boolean;
  /** The threshold's long word was found */
  longWord: boolean;
}

/** Why the streak moved (the screens say it) */
export type StreakWhy = "perfect" | "onTime" | "late" | "life" | "kept" | "frozen";

/**
 * The streak after a round. Not passed without a life spent (the RED, the
 * game's end): as it was. The era's rules: RACHA CONGELADA keeps it (only a
 * life still takes it to 0), VIENTO A FAVOR doubles what it gains.
 */
export function nextStreak(
  streak: number,
  r: StreakRound,
  fx: { rachaFrozen?: boolean; rachaStepFactor?: number } = {},
): { streak: number; why: StreakWhy } {
  if (r.lifeUsed) return { streak: 0, why: "life" };
  if (!r.passed) return { streak, why: "kept" };
  if (fx.rachaFrozen) return { streak, why: "frozen" };
  const step = r.isPerfect ? STREAK_PERFECT : r.onTime ? STREAK_ON_TIME : 0;
  const up = step * (fx.rachaStepFactor ?? 1) + (r.longWord ? STREAK_LONG_WORD : 0);
  const why: StreakWhy = r.isPerfect ? "perfect" : r.onTime ? "onTime" : "late";
  if (up > 0) return { streak: streak + up, why };
  return { streak: Math.max(0, streak + STREAK_LATE), why };
}

export const qualityBonus = (pct: number) =>
  QUALITY_BONUS.find(([min]) => pct >= min)?.[1] ?? 0;

export interface RoundInput {
  level: number;
  /** Points of the words found (letters) */
  letterPoints: number;
  /** What MODO LEXIO added on top (×2 / ×3), FICHA DE ORO's in */
  lexioExtra: number;
  /** Of it, what FICHA DE ORO added */
  goldExtra?: number;
  /** Challenges active in the round */
  mechanics: number;
  /** Seconds left when the round ended */
  secondsLeft: number;
  /** Seconds the round had */
  roundSeconds: number;
  /** % of the board's points found */
  completionPct: number;
  /** Round challenge completed: its points (0 if not) */
  challengePoints: number;
  threshold: boolean;
  passed: boolean;
}

export interface RoundScore {
  /** The words' points, MODO LEXIO's and FICHA DE ORO's in */
  letters: number;
  /** Of them: what MODO LEXIO / SÚPER LEXIO added, and FICHA DE ORO */
  lexio?: number;
  gold?: number;
  level: number;
  challenges: number;
  speed: number;
  quality: number;
  challenge: number;
  threshold: number;
  subtotal: number;
  racha: number;
  total: number;
}

export function roundScore(r: RoundInput, racha: number): RoundScore {
  const letters = r.letterPoints + r.lexioExtra;
  const level = r.passed ? POINTS_PER_LEVEL * r.level : 0;
  const challenges = Math.round(r.letterPoints * CHALLENGE_SHARE * r.mechanics);
  const speed = r.passed ? speedPoints(r.letterPoints, r.secondsLeft, r.roundSeconds) : 0;
  const quality = r.passed ? qualityBonus(r.completionPct) : 0;
  const challenge = r.passed ? r.challengePoints : 0;
  const threshold = r.passed && r.threshold ? THRESHOLD_POINTS : 0;
  const subtotal = letters + level + challenges + speed + quality + challenge + threshold;
  const gold = Math.min(r.goldExtra ?? 0, r.lexioExtra);
  return {
    letters,
    lexio: r.lexioExtra - gold,
    gold,
    level,
    challenges,
    speed,
    quality,
    challenge,
    threshold,
    subtotal,
    racha,
    total: Math.round(subtotal * racha),
  };
}

/** The streak after a passed round: +0,1 at 70 % or more, back to ×1 below
 *  it or when a life is spent */
export const eraPoints = (era: number) => ERA_POINTS * era;

/** ×1,0 · ×1,05 · ×1,3 (two decimals only when needed) */
export const fmtRacha = (x: number) => {
  const hundredths = Math.round(x * 100);
  const text = hundredths % 10 === 0 ? (hundredths / 100).toFixed(1) : (hundredths / 100).toFixed(2);
  return `×${text.replace(".", ",")}`;
};
