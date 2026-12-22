/**
 * INFINITO arcade: points of a round (the BABEL-like calculator).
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

/** A perfect level (or PERFECTO PREMIADO's 90 %): this share of its
 *  letters' points on top (December 2026: it gave seconds before; the
 *  streak that multiplied everything is gone) */
export const PERFECT_SHARE = 0.15;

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
  /** Of the letters' points, what the golden word added (its ×2) */
  goldenExtra?: number;
  /** The level gets the perfect prize (all found, or PERFECTO PREMIADO) */
  perfectPrize?: boolean;
}

export interface RoundScore {
  /** The words' points, MODO LEXIO's and FICHA DE ORO's in */
  letters: number;
  /** Of them: what MODO LEXIO / SÚPER LEXIO added, FICHA DE ORO and the
   *  golden word */
  lexio?: number;
  gold?: number;
  golden?: number;
  level: number;
  challenges: number;
  speed: number;
  quality: number;
  challenge: number;
  threshold: number;
  /** The perfect prize */
  perfect?: number;
  total: number;
}

export function roundScore(r: RoundInput): RoundScore {
  const letters = r.letterPoints + r.lexioExtra;
  const level = r.passed ? POINTS_PER_LEVEL * r.level : 0;
  const challenges = Math.round(r.letterPoints * CHALLENGE_SHARE * r.mechanics);
  const speed = r.passed ? speedPoints(r.letterPoints, r.secondsLeft, r.roundSeconds) : 0;
  const quality = r.passed ? qualityBonus(r.completionPct) : 0;
  const challenge = r.passed ? r.challengePoints : 0;
  const threshold = r.passed && r.threshold ? THRESHOLD_POINTS : 0;
  const perfect = r.passed && r.perfectPrize ? Math.round(letters * PERFECT_SHARE) : 0;
  const gold = Math.min(r.goldExtra ?? 0, r.lexioExtra);
  return {
    letters,
    lexio: r.lexioExtra - gold,
    gold,
    golden: r.goldenExtra ?? 0,
    level,
    challenges,
    speed,
    quality,
    challenge,
    threshold,
    perfect,
    total: letters + level + challenges + speed + quality + challenge + threshold + perfect,
  };
}

export const eraPoints = (era: number) => ERA_POINTS * era;

/** A level's points as the era's table tells them: a few groups, each
 *  adding up its parts. Every part of `total` is in one of them. */
export interface ScoreGroup {
  key: "words" | "speed" | "board" | "level";
  parts: { key: string; of: (s: RoundScore) => number }[];
}
export const SCORE_GROUPS: ScoreGroup[] = [
  {
    key: "words",
    parts: [
      { key: "letters", of: (s) => s.letters - (s.lexio ?? 0) - (s.gold ?? 0) - (s.golden ?? 0) },
      // (golden words and FICHA DE ORO's tile, together)
      { key: "golden", of: (s) => (s.golden ?? 0) + (s.gold ?? 0) },
      { key: "lexio", of: (s) => s.lexio ?? 0 },
    ],
  },
  {
    key: "speed",
    parts: [
      { key: "speed", of: (s) => s.speed },
      { key: "challenges", of: (s) => s.challenges + s.challenge },
    ],
  },
  {
    key: "board",
    parts: [
      { key: "quality", of: (s) => s.quality },
      { key: "perfect", of: (s) => s.perfect ?? 0 },
    ],
  },
  {
    key: "level",
    parts: [
      { key: "level", of: (s) => s.level },
      { key: "threshold", of: (s) => s.threshold },
    ],
  },
];
export const groupPoints = (g: ScoreGroup, s: RoundScore) => g.parts.reduce((n, x) => n + x.of(s), 0);
