/**
 * INFINITO arcade: eras of 5 levels. Each era brings a new challenge, its
 * last level is the threshold (harder board, bigger goal) and finishing it
 * gives seconds back and, every 3 eras, a life.
 */
import type { MechanicKey } from "../types";

export const ERA_SIZE = 5;

/** What each era brings (era 1 is the warm-up, after era 7 the infinite era) */
export const ERA_MECHANICS: MechanicKey[][] = [
  [],
  ["still"],
  ["dark"],
  ["lightning"],
  ["fake", "hidden"],
  ["mirrored"],
  ["first"],
];
export const LAST_NAMED_ERA = ERA_MECHANICS.length;

export const eraOf = (level: number) => Math.ceil(Math.max(1, level) / ERA_SIZE);
/** 1–5 inside its era */
export const levelInEra = (level: number) => ((Math.max(1, level) - 1) % ERA_SIZE) + 1;
export const isThreshold = (level: number) => levelInEra(level) === ERA_SIZE;
export const isInfiniteEra = (era: number) => era > LAST_NAMED_ERA;
export const eraLevels = (era: number) =>
  Array.from({ length: ERA_SIZE }, (_, i) => (era - 1) * ERA_SIZE + i + 1);

/** The challenges an era brings with it (none in the infinite era) */
export const newMechanicsOf = (era: number): MechanicKey[] =>
  era >= 1 && era <= LAST_NAMED_ERA ? ERA_MECHANICS[era - 1] : [];

/** Every challenge unlocked by this level */
export const unlockedMechanics = (level: number): MechanicKey[] =>
  ERA_MECHANICS.slice(0, Math.min(eraOf(level), LAST_NAMED_ERA)).flat();

// ── Goal ──────────────────────────────────────────────────────

export const OBJECTIVE_START = 35;
export const OBJECTIVE_MAX = 75;
/** The threshold level asks for more (less in the warm-up era) */
export const THRESHOLD_EXTRA = 10;
export const THRESHOLD_EXTRA_FIRST_ERA = 5;

/** % of the board's points needed: one point more per level, up to 75 % */
export const objectivePct = (level: number) => {
  const base = Math.min(OBJECTIVE_MAX, OBJECTIVE_START + Math.max(1, level) - 1);
  if (!isThreshold(level)) return base;
  return base + (eraOf(level) === 1 ? THRESHOLD_EXTRA_FIRST_ERA : THRESHOLD_EXTRA);
};

// ── Challenges per level ──────────────────────────────────────

/** The era's new challenge shows up this often (its first level: always) */
export const NEW_MECHANIC_CHANCE = 0.85;

/** How many challenges a level draws */
export const mechanicsCount = (level: number, rand: () => number = Math.random) => {
  const era = eraOf(level);
  if (era <= 1) return 0;
  if (era <= 3) return 1;
  if (era === 4) return rand() < 0.5 ? 1 : 2;
  if (era <= LAST_NAMED_ERA) return 2;
  if (level <= LAST_NAMED_ERA * ERA_SIZE + ERA_SIZE) return rand() < 0.5 ? 2 : 3;
  return 3;
};

const shuffle = <T,>(xs: T[], rand: () => number) =>
  xs
    .map((x) => ({ x, k: rand() }))
    .sort((a, b) => a.k - b.k)
    .map(({ x }) => x);

/**
 * The challenges of a level: the era's new ones almost always (always on its
 * first level), the rest drawn among the unlocked ones, preferring those the
 * previous level didn't have so they rotate.
 */
export function drawArcadeMechanics(
  level: number,
  previous: MechanicKey[] = [],
  rand: () => number = Math.random,
): MechanicKey[] {
  const n = mechanicsCount(level, rand);
  if (n === 0) return [];
  const era = eraOf(level);
  const fresh = newMechanicsOf(era).filter(
    () => levelInEra(level) === 1 || rand() < NEW_MECHANIC_CHANCE,
  );
  const picked = shuffle(fresh, rand).slice(0, n);
  const rest = unlockedMechanics(level).filter((m) => !picked.includes(m));
  const notBefore = shuffle(rest.filter((m) => !previous.includes(m)), rand);
  const before = shuffle(rest.filter((m) => previous.includes(m)), rand);
  for (const m of [...notBefore, ...before]) {
    if (picked.length >= n) break;
    picked.push(m);
  }
  return picked;
}

// ── Time ──────────────────────────────────────────────────────

export const START_TIME = 90;
export const MIN_TIME = 40;
/** A round that isn't perfect takes this away; a perfect one, nothing */
export const SECONDS_PER_ROUND = 1;
export const ERA_END_SECONDS = 2;
export const MAX_ERA_BONUS_SECONDS = 4;

/** Seconds for the next round (negative: taken away) */
export const secondsAfterRound = (isPerfect: boolean, gameTime: number) =>
  isPerfect || gameTime - SECONDS_PER_ROUND < MIN_TIME ? 0 : -SECONDS_PER_ROUND;

export interface EraTimeInput {
  /** Rounds of the era at 90 % or more */
  roundsAt90: number;
  lifeUsed: boolean;
  /** Seconds the era's rounds took away */
  secondsLostInRounds: number;
  gameTime: number;
}

/**
 * Seconds when an era ends: −2 always, then up to +4 for how it was played
 * (+1 per round at 90 % or more, +1 without using a life). The whole era
 * (its rounds and this) always takes at least 1 s away.
 */
export function eraEndSeconds(e: EraTimeInput) {
  const bonus = Math.min(MAX_ERA_BONUS_SECONDS, e.roundsAt90 + (e.lifeUsed ? 0 : 1));
  const cap = Math.max(0, e.secondsLostInRounds + ERA_END_SECONDS - 1);
  const delta = -ERA_END_SECONDS + Math.min(bonus, cap);
  // Never below the minimum
  return Math.max(delta, Math.min(0, MIN_TIME - e.gameTime));
}

// ── Lives ─────────────────────────────────────────────────────

export const MAX_LIVES = 1;
/** One life every 3 eras */
export const eraGivesLife = (era: number) => era % 3 === 0;
export const livesAfterEra = (era: number, lives: number) =>
  eraGivesLife(era) ? Math.min(MAX_LIVES, lives + 1) : lives;
