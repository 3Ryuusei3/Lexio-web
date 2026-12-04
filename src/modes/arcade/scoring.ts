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

/** The streak grows with every level passed: more the better it went */
export const RACHA_STEP_GOAL = 0.05;
export const RACHA_STEP_GOOD = 0.1;
export const RACHA_STEP_PERFECT = 0.25;
/** A round at this % of the board or more is a good one */
export const RACHA_GOOD_PCT = 80;
export const RACHA_MAX = 2;

export const qualityBonus = (pct: number) =>
  QUALITY_BONUS.find(([min]) => pct >= min)?.[1] ?? 0;

export interface RoundInput {
  level: number;
  /** Points of the words found (letters) */
  letterPoints: number;
  /** What MODO LEXIO added on top (×2 / ×3) */
  lexioExtra: number;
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
  letters: number;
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
  return {
    letters,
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
/** The step a passed round adds to the streak */
export const rachaStep = (completionPct: number, isPerfect: boolean) =>
  isPerfect ? RACHA_STEP_PERFECT : completionPct >= RACHA_GOOD_PCT ? RACHA_STEP_GOOD : RACHA_STEP_GOAL;

/** After a round: a level passed adds its step (up to ×2; × stepFactor
 *  with VIENTO A FAVOR); a life spent takes it back to ×1 */
export const nextRacha = (
  racha: number,
  completionPct: number,
  lifeUsed = false,
  isPerfect = false,
  stepFactor = 1,
) =>
  lifeUsed
    ? 1
    : Math.min(
        RACHA_MAX,
        Math.round((racha + rachaStep(completionPct, isPerfect) * stepFactor) * 100) / 100,
      );

export const eraPoints = (era: number) => ERA_POINTS * era;

/** ×1,0 · ×1,05 · ×1,3 (two decimals only when needed) */
export const fmtRacha = (x: number) => {
  const hundredths = Math.round(x * 100);
  const text = hundredths % 10 === 0 ? (hundredths / 100).toFixed(1) : (hundredths / 100).toFixed(2);
  return `×${text.replace(".", ",")}`;
};
