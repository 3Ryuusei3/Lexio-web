/**
 * INFINITO arcade: eras of 3 levels. New challenges come one at a time, in a
 * different order every game: on the last level of each of the first three
 * eras (the threshold), then on the first and the last of eras 4 and 5, so
 * all of them have shown by level 15; then the infinite era mixes them. An
 * era's last level is the threshold (longer board word, bigger goal);
 * finishing it costs a second more and, some eras, gives a life.
 */
import type { MechanicKey } from "../types";
import { byBoardSize } from "../../utils/boardSize";

export const ERA_SIZE = 3;

/** Every challenge (the order a game meets them is drawn: newChallengeOrder) */
export const ALL_MECHANICS: MechanicKey[] = [
  "still",
  "mirrored",
  "dark",
  "lightning",
  "fake",
  "hidden",
  "first",
];
/** Where each new challenge comes: every era's end at first, then each
 *  era's start and end (never two on the same level) */
export const UNLOCK_LEVELS = [3, 6, 9, 10, 12, 13, 15];

export const eraOf = (level: number) => Math.ceil(Math.max(1, level) / ERA_SIZE);
/** 1–3 inside its era */
export const levelInEra = (level: number) => ((Math.max(1, level) - 1) % ERA_SIZE) + 1;
export const isThreshold = (level: number) => levelInEra(level) === ERA_SIZE;
/** The last era with a new challenge; after it, the infinite era */
export const LAST_NAMED_ERA = eraOf(UNLOCK_LEVELS[UNLOCK_LEVELS.length - 1]);
export const isInfiniteEra = (era: number) => era > LAST_NAMED_ERA;
export const eraLevels = (era: number) =>
  Array.from({ length: ERA_SIZE }, (_, i) => (era - 1) * ERA_SIZE + i + 1);

const shuffle = <T,>(xs: T[], rand: () => number) =>
  xs
    .map((x) => ({ x, k: rand() }))
    .sort((a, b) => a.k - b.k)
    .map(({ x }) => x);

/** The order a game meets the challenges (drawn when it starts) */
/** The challenges that are hard to grasp at first (they act on the list,
 *  not the tiles): never among the first two a game meets */
const LATE_MECHANICS: MechanicKey[] = ["first", "lightning"];
export const newChallengeOrder = (rand: () => number = Math.random) => {
  const early = shuffle(ALL_MECHANICS.filter((m) => !LATE_MECHANICS.includes(m)), rand);
  const rest = shuffle([...early.slice(2), ...LATE_MECHANICS], rand);
  return [...early.slice(0, 2), ...rest];
};

/** How many challenges have come by this level */
const unlockedCount = (level: number) => UNLOCK_LEVELS.filter((l) => l <= level).length;

/** Every challenge that has come by this level */
export const unlockedMechanics = (level: number, order: MechanicKey[] = ALL_MECHANICS): MechanicKey[] =>
  order.slice(0, unlockedCount(level));

/** The challenge this level brings for the first time (null: none) */
export const newMechanicAt = (level: number, order: MechanicKey[] = ALL_MECHANICS): MechanicKey | null => {
  const i = UNLOCK_LEVELS.indexOf(level);
  return i >= 0 ? (order[i] ?? null) : null;
};

// ── Goal ──────────────────────────────────────────────────────

/** Era 1, the warm-up: an easy goal that grows 5 points per level (alone
 *  5 lower: ../groupGoal) */
export const OBJECTIVE_WARMUP = [30, 35, 40];
/** From era 2 it climbs evenly, about 1.5 points per level, from 45 % to
 *  75 % by era 9 (it stayed near 35 % until era 5: with the hint letters
 *  of the first eras, no goal at all; alone, about 50 % after era 3)… */
export const OBJECTIVE_START = 45;
export const OBJECTIVE_HIGH_ERA = 9;
export const OBJECTIVE_HIGH = 75;
/** …then slower, to the ceiling by era 12: no goal asks more, thresholds
 *  included */
export const OBJECTIVE_MAX_ERA = 12;
export const OBJECTIVE_MAX = 80;
/** The threshold level asks for more (not in the warm-up) */
export const THRESHOLD_EXTRA = 6;

/** % of the board's points needed to pass, with what the era's rules add
 *  (goalDelta) and what the threshold asks on top */
export const goalPct = (level: number, goalDelta = 0, thresholdExtra = THRESHOLD_EXTRA) => {
  const l = Math.max(1, level);
  if (eraOf(l) === 1) return OBJECTIVE_WARMUP[l - 1] + goalDelta;
  const firstOf = (era: number) => (era - 1) * ERA_SIZE + 1;
  // Evenly from one point to another, by level
  const between = (from: number, a: number, to: number, b: number) =>
    Math.round(a + ((b - a) * Math.min(l - from, to - from)) / (to - from));
  const highFrom = firstOf(OBJECTIVE_HIGH_ERA);
  const steady =
    l < highFrom
      ? between(firstOf(2), OBJECTIVE_START, highFrom, OBJECTIVE_HIGH)
      : // Then to the ceiling, 80 %, at era 12's first level
        between(highFrom, OBJECTIVE_HIGH, firstOf(OBJECTIVE_MAX_ERA), OBJECTIVE_MAX);
  const asked = isThreshold(l) ? steady + thresholdExtra : steady;
  return Math.min(OBJECTIVE_MAX, asked) + goalDelta;
};

/** % of the board's points needed to pass (without the era's rules) */
export const objectivePct = (level: number) => goalPct(level);

// ── Challenges per level ──────────────────────────────────────

/** From this level on, every level draws 3 challenges */
export const ALL_THREE_FROM = (LAST_NAMED_ERA + 1) * ERA_SIZE + 1;

/** How many challenges a level draws: 1 until level 9, 2 until 15, then
 *  2 or 3 in the infinite era's first one, and 3 (never more than have
 *  come) */
/** From this level (era 9) on, every level draws 4 */
export const ALL_FOUR_FROM = 8 * ERA_SIZE + 1;

/** Two challenges from level 8 (era 3's second level); levels 13 and 15
 *  (era 5's, each with a new one) three */
export const TWO_FROM = 8;
export const THREE_AT = [13, 15];

export const mechanicsCount = (level: number, rand: () => number = Math.random) => {
  const cap =
    level >= ALL_FOUR_FROM
      ? 4
      : level < TWO_FROM
      ? 1
      : level <= UNLOCK_LEVELS[UNLOCK_LEVELS.length - 1]
        ? THREE_AT.includes(level)
          ? 3
          : 2
        : level < ALL_THREE_FROM
          ? rand() < 0.5
            ? 2
            : 3
          : 3;
  return Math.min(cap, unlockedCount(level));
};

/**
 * The challenges of a level: the one it brings for the first time, always;
 * the rest drawn among those that have come, preferring the ones the
 * previous level didn't have so they rotate.
 */
export function drawArcadeMechanics(
  level: number,
  previous: MechanicKey[] = [],
  rand: () => number = Math.random,
  order: MechanicKey[] = ALL_MECHANICS,
): MechanicKey[] {
  const n = mechanicsCount(level, rand);
  if (n === 0) return [];
  const fresh = newMechanicAt(level, order);
  const picked: MechanicKey[] = fresh ? [fresh] : [];
  const rest = unlockedMechanics(level, order).filter((m) => !picked.includes(m));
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
/** What a level costs: 1 s, and 1 s more the era's last one (the
 *  threshold: 2 s); in the infinite era 2 s (3 s the threshold). Perfect
 *  levels too (only RELOJ A SALVO keeps them). Seconds are never won back,
 *  however an era was played */
export const SECONDS_PER_ROUND = 1;
export const ERA_END_SECONDS = 1;

/** Seconds for the next round when nothing else is known (see payClock) */
export const secondsAfterRound = (gameTime: number, loss = SECONDS_PER_ROUND) =>
  Math.max(-loss, Math.min(0, MIN_TIME - gameTime));

/** A level's own cost in seconds (perfect ones too: December 2026; they
 *  get points and hints instead, see ./scoring and perfectHintsFor) */
export const levelCost = (loss = SECONDS_PER_ROUND) => loss;

/** The perfect prize's word starts on the next level: 2 on the smallest
 *  board (12 words) up to 6 on the biggest (24), in proportion */
export const PERFECT_HINTS_MIN = 2;
export const PERFECT_HINTS_MAX = 6;
export const perfectHintsFor = (boardWords: number) =>
  byBoardSize(PERFECT_HINTS_MIN, PERFECT_HINTS_MAX, boardWords);

/** What the clock moves for a cost: never below the minimum */
export const payClock = (gameTime: number, cost: number) =>
  0 - Math.min(cost, Math.max(0, gameTime - MIN_TIME));

// ── Lives ─────────────────────────────────────────────────────

export const MAX_LIVES = 1;
/** At most one life at a time */
/** A life at the end of eras 5, 15, 25… */
export const eraGivesLife = (era: number) => era % 10 === 5;
export const livesAfterEra = (era: number, lives: number) =>
  eraGivesLife(era) ? Math.min(MAX_LIVES, lives + 1) : lives;
