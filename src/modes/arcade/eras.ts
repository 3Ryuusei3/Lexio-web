/**
 * INFINITO arcade: eras of 3 levels. Era 1 is the warm-up; each of the next
 * four brings new challenges (two at a time, so they've all shown by level
 * 13), then the infinite era mixes them. An era's last level is the
 * threshold (longer board word, bigger goal); finishing it gives seconds
 * back and, every 3 eras, a life.
 */
import type { MechanicKey } from "../types";

export const ERA_SIZE = 3;

/** What each era brings (era 1 is the warm-up, after era 5 the infinite
 *  era): the gentle ones first, in pairs that go together */
export const ERA_MECHANICS: MechanicKey[][] = [
  [],
  ["still", "mirrored"],
  ["dark", "lightning"],
  ["fake", "hidden"],
  ["first"],
];
export const LAST_NAMED_ERA = ERA_MECHANICS.length;
/** From this level on, every level draws 3 challenges (the infinite era's
 *  first one draws 2 or 3) */
export const ALL_THREE_FROM = (LAST_NAMED_ERA + 1) * ERA_SIZE + 1;

export const eraOf = (level: number) => Math.ceil(Math.max(1, level) / ERA_SIZE);
/** 1–3 inside its era */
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

/** Era 1, the warm-up: an easy goal that grows 3 points per level */
export const OBJECTIVE_WARMUP = [20, 24, 28];
/** From era 2: one point more per level, up to 75 % */
export const OBJECTIVE_START = 33;
export const OBJECTIVE_MAX = 75;
/** The threshold level asks for more (not in the warm-up) */
export const THRESHOLD_EXTRA = 6;

/** % of the board's points needed to pass */
export const objectivePct = (level: number) => {
  const l = Math.max(1, level);
  if (eraOf(l) === 1) return OBJECTIVE_WARMUP[l - 1];
  const base = Math.min(OBJECTIVE_MAX, OBJECTIVE_START + l - (ERA_SIZE + 1));
  return isThreshold(l) ? base + THRESHOLD_EXTRA : base;
};

// ── Challenges per level ──────────────────────────────────────

/** An era's new challenge shows up this often (on its first level, one of
 *  them always) */
export const NEW_MECHANIC_CHANCE = 0.85;

/** How many challenges a level draws */
export const mechanicsCount = (level: number, rand: () => number = Math.random) => {
  const era = eraOf(level);
  if (era <= 1) return 0;
  if (era <= 3) return 1;
  if (era === 4) return rand() < 0.5 ? 1 : 2;
  if (era <= LAST_NAMED_ERA) return 2;
  if (level < ALL_THREE_FROM) return rand() < 0.5 ? 2 : 3;
  return 3;
};

/** How many challenges the levels of an era draw: [fewest, most] */
export const mechanicsRange = (era: number): [number, number] => {
  if (era <= 1) return [0, 0];
  if (era <= 3) return [1, 1];
  if (era === 4) return [1, 2];
  if (era <= LAST_NAMED_ERA) return [2, 2];
  return era * ERA_SIZE < ALL_THREE_FROM ? [2, 3] : [3, 3];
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
  // (one the previous level didn't have is always in the running)
  const fresh = newMechanicsOf(era).filter(
    (m) => levelInEra(level) === 1 || !previous.includes(m) || rand() < NEW_MECHANIC_CHANCE,
  );
  // (the new one the previous level didn't have first, so an era's pair
  // both show by its second level)
  const picked = [
    ...shuffle(fresh.filter((m) => !previous.includes(m)), rand),
    ...shuffle(fresh.filter((m) => previous.includes(m)), rand),
  ].slice(0, n);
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
export const MAX_ERA_BONUS_SECONDS = 2;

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
 * Seconds when an era ends: −2 always, then up to +2 for how it was played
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
