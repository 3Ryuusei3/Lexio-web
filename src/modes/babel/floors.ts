/**
 * The tower: 10 floors that get harder, never too much (cards move these
 * numbers). Harder difficulties shift the table (goal up, less time, one
 * more challenge sooner) besides their own word lists.
 */
import Difficulty from "../../types/Difficulty";
import Mechanics from "../../types/Mechanics";
import type { BoardSpec, MechanicKey } from "../types";
import { CARD_BY_ID, FATE_HARD, type BabelEffects, type OwnedCard } from "./cards";
import { BOSS_LIFE_SHARE } from "./bosses";
import { BOARD_WORDS } from "../infinite";
import { GROUP_GOAL_MAX, groupTimeFactor } from "../groupGoal";
import { SHOW_LETTERS_RANGE } from "../../constant";
import { NO_MECHANICS } from "../../constant/noMechanics";
export { NO_MECHANICS };

export const FLOORS = 10;
export const BOSS_FLOOR = 10;
/** A shop opens after these floors */
export const SHOP_AFTER_FLOORS = [3, 9];
/** An event after these floors: +5 s per floor, a random card or coins */
export const EVENT_AFTER_FLOORS = [6];
/** The stop on the way up after a floor, if there is one */
export const stopAfter = (floor: number): "shop" | "event" | null =>
  SHOP_AFTER_FLOORS.includes(floor) ? "shop" : EVENT_AFTER_FLOORS.includes(floor) ? "event" : null;
/** How high a floor is in the drawn tower, where every stop is a storey too
 *  (floor 1 = 1; the stop after a floor, one over it) */
export const towerLevel = (floor: number) =>
  floor + [...SHOP_AFTER_FLOORS, ...EVENT_AFTER_FLOORS].filter((s) => s < floor).length;
/** The event's extra floor ("piso dorado"): short and easy, no challenges,
 *  its word points ×2 and its coins count; but it isn't a floor climbed (no
 *  climb points nor ×0,05, no card after it). Failing it costs nothing */
export const BONUS_FLOOR_TIME = 45;
export const BONUS_FLOOR_OBJECTIVE = 30;
export const BONUS_FLOOR_POINTS = 2;

export interface FloorSpec {
  /** Board word length */
  letters: [number, number];
  /** % of the points to reach (boss: its life) */
  objective: number;
  time: number;
  /** How many challenges: [min, max] */
  challenges: [number, number];
  showLettersPct: number;
}

// The goal climbs ~3 points a floor (40 % → 65 %; it ended at 60 % before
// MODO LEXIO, whose hints help, came to BABEL), the clock loses 2 s a
// floor and the challenges come sooner (2 from floor 7). Floors 6–9 have
// 2–3 s more (5–9) and floor 6 one challenge less than before: the played runs
// (Dec 2026) went from ~90 % passed on floors 1–4 to ~65 % on 6–9
const TABLE: FloorSpec[] = [
  { letters: [5, 6], objective: 40, time: 80, challenges: [0, 0], showLettersPct: 60 },
  { letters: [6, 6], objective: 43, time: 78, challenges: [0, 1], showLettersPct: 60 },
  { letters: [6, 6], objective: 46, time: 76, challenges: [1, 1], showLettersPct: 55 },
  { letters: [6, 7], objective: 50, time: 74, challenges: [1, 1], showLettersPct: 55 },
  { letters: [7, 7], objective: 53, time: 74, challenges: [1, 2], showLettersPct: 50 },
  { letters: [7, 7], objective: 56, time: 73, challenges: [1, 2], showLettersPct: 50 },
  { letters: [7, 8], objective: 59, time: 71, challenges: [2, 2], showLettersPct: 45 },
  { letters: [8, 8], objective: 62, time: 69, challenges: [2, 2], showLettersPct: 45 },
  { letters: [8, 8], objective: 65, time: 67, challenges: [2, 3], showLettersPct: 40 },
  { letters: [8, 8], objective: BOSS_LIFE_SHARE, time: 90, challenges: [0, 0], showLettersPct: 40 },
];

// FÁCIL (kids) only changes the dictionary: same rules as ESTÁNDAR
const DIFFICULTY_SHIFT: Record<
  "kids" | "easy" | "medium" | "hard",
  { objective: number; time: number; extraChallengeFrom: number | null }
> = {
  kids: { objective: 0, time: 0, extraChallengeFrom: null },
  easy: { objective: 0, time: 0, extraChallengeFrom: null },
  medium: { objective: 2, time: -3, extraChallengeFrom: 7 },
  hard: { objective: 4, time: -6, extraChallengeFrom: 5 },
};

const shiftFor = (difficulty: Difficulty) =>
  DIFFICULTY_SHIFT[difficulty === "daily" ? "medium" : difficulty];

export const floorSpec = (floor: number, difficulty: Difficulty): FloorSpec => {
  const base = TABLE[Math.min(Math.max(floor, 1), FLOORS) - 1];
  const shift = shiftFor(difficulty);
  const isBoss = floor >= BOSS_FLOOR;
  const extra =
    !isBoss && shift.extraChallengeFrom !== null && floor >= shift.extraChallengeFrom
      ? 1
      : 0;
  return {
    ...base,
    objective: base.objective + shift.objective,
    time: base.time + (isBoss ? 0 : shift.time),
    challenges: [
      Math.min(3, base.challenges[0] + extra),
      Math.min(3, base.challenges[1] + extra),
    ],
  };
};

/** When the floor's challenges show: at this % of its time left (the
 *  cards move it: Máscara mejorada earlier, Vértigo later) */
export const revealPct = (floor: number, difficulty: Difficulty, e: BabelEffects) =>
  Math.max(5, Math.min(SHOW_LETTERS_RANGE.START.PERCENTAGE + 30, floorSpec(floor, difficulty).showLettersPct + e.revealBonusPct));

/** Goal % with the cards and how many play (../groupGoal: alone 5 lower,
 *  three or more higher); never below 25 % nor above 85 % (a group, 90 %).
 *  The boss's life only grows with a group, half of it: its rules already
 *  hit everyone at once */
export const floorObjective = (
  floor: number,
  difficulty: Difficulty,
  e: BabelEffects,
  groupDelta = 0,
): number => {
  const spec = floorSpec(floor, difficulty);
  // The boss's life isn't moved by the goal cards
  if (floor >= BOSS_FLOOR) return spec.objective + Math.round(Math.max(0, groupDelta) / 2);
  const max = groupDelta > 0 ? GROUP_GOAL_MAX : 85;
  return Math.min(max, Math.max(25, spec.objective + e.objectiveDelta + groupDelta));
};

/** Most points a floor's goal asks for (before the cards' boost): the goal
 *  is a share of the board, and a very rich board asked 1,5–2× the usual.
 *  About the usual goals' upper quarter (played runs, Dec 2026), a bit
 *  more on harder difficulties */
// (raised with the goals when MODO LEXIO came: the same share of them)
const GOAL_CAP = [45, 55, 62, 73, 92, 109, 121, 139, 157];
// (a group's: as much higher as its goal, or a rich board would undo it)
export const floorGoalCap = (floor: number, difficulty: Difficulty, groupDelta = 0): number => {
  if (floor >= BOSS_FLOOR) return Infinity;
  const base = GOAL_CAP[Math.min(Math.max(floor, 1), GOAL_CAP.length) - 1];
  const d = difficulty === "hard" ? 1.1 : difficulty === "easy" || difficulty === "kids" ? 1 : 1.05;
  const group = 1 + Math.max(0, groupDelta) / floorSpec(floor, difficulty).objective;
  return Math.round(base * d * group);
};

/** Floor time with the cards and what was carried over (min 20 s); a group
 *  has a little less (../groupGoal), what the cards add stays whole */
export const floorTime = (
  floor: number,
  difficulty: Difficulty,
  e: BabelEffects,
  carriedSeconds = 0,
  players = 1,
): number => {
  const spec = floorSpec(floor, difficulty);
  // Cansancio: a few seconds less on every floor after it was picked
  const fatigue = e.fatigueSeconds * Math.max(0, floor - e.fatigueSince);
  const time = (spec.time * groupTimeFactor(players) + e.timeBonus - fatigue) * e.timeFactor + carriedSeconds;
  return Math.max(20, Math.round(time));
};

/** Words on a floor's board (min, max): the same limits as INFINITO (12–24,
 *  BOARD_WORDS); floor 1 exactly the minimum (the climb starts easy), from
 *  floor 8 at least 14 */
export const floorWordCount = (floor: number): [number, number] =>
  floor <= 1 ? [BOARD_WORDS.MIN, BOARD_WORDS.MIN]
  : floor <= 7 ? [BOARD_WORDS.MIN, BOARD_WORDS.MAX]
  : [14, BOARD_WORDS.MAX];

/** Floor 2: a board word full of easy letters (half of them A, S or E) */
export const EASY_BOARD_LETTERS = "ase";

export const floorBoard = (
  floor: number,
  e: BabelEffects,
): BoardSpec => {
  const spec = floorSpec(floor, "easy");
  // Letra extra / Letra robada: one letter more / less (5 to 9)
  const [min, max] = spec.letters.map((n) => Math.max(5, Math.min(9, n + e.extraLetters)));
  return {
    wordLength: [4, 9],
    wordCount: floorWordCount(floor),
    letterRule: null,
    strict: {
      minLen: min,
      maxLen: max,
      maxRare: floor <= 3 ? 0 : floor <= 6 ? 1 : undefined,
      baseMustBeEasy: floor <= 2,
      ...(floor === 2 ? { easyLetters: { letters: EASY_BOARD_LETTERS, min: Math.ceil(min / 2) } } : {}),
    },
    minEasyShare: floor <= 2 ? 0.7 : null,
    ...(e.boardLetter ? { repeatLetter: e.boardLetter.toLowerCase() } : {}),
    ...(e.boardWord ? { forcedWord: e.boardWord } : {}),
  };
};

/** Jugada maestra: can this floor's board have words of 7+ letters (its
 *  board word, with Medida justa / Cartógrafo, has 7 letters or more)? */
export const canHaveLongWords = (floor: number, e: BabelEffects): boolean =>
  e.boardWord ? e.boardWord.length >= 7 : (floorBoard(floor, e).strict?.maxLen ?? 9) >= 7;

/** Marea: what its floors take off the goal (%; negative; the goal never
 *  goes under 25 %, see floorObjective) */
export const tideDelta = (e: BabelEffects, floors: number) => -e.tidePct * floors;

/** Is there a shop after this floor (Purista: none; with Tijeras only the
 *  first one) */
export const shopAfter = (floor: number, e: BabelEffects) =>
  SHOP_AFTER_FLOORS.includes(floor) &&
  !e.noShop &&
  !(e.noLateShop && floor === SHOP_AFTER_FLOORS[SHOP_AFTER_FLOORS.length - 1]);

/** How many challenges a floor draws, with the cards (Escudo fewer,
 *  Vértigo more; never on the boss's floor) */
const challengeCount = (
  floor: number,
  difficulty: Difficulty,
  e: BabelEffects,
  rand: () => number,
): number => {
  const [min, max] = floorSpec(floor, difficulty).challenges;
  let count = min + Math.floor(rand() * (max - min + 1));
  if (e.shield > 0) count = Math.max(0, count - e.shield);
  else if (e.shield < 0 && floor < BOSS_FLOOR) count = Math.min(3, count - e.shield);
  return count;
};

/** Destino's sets: "a+b" (the challenges, besides the pacts' ones); the
 *  harder one, "a+b+c!" */
export const FATE_JOIN = "+";
export const fateSet = (pick: string): MechanicKey[] =>
  pick ? (pick.replace(FATE_HARD, "").split(FATE_JOIN).filter(Boolean) as MechanicKey[]) : [];
/** Destino: is this the harder set (its floor's words +25 %)? */
export const fateHard = (pick: string) => pick.endsWith(FATE_HARD);

/** How hard each challenge is (Destino): from one that hardly gets in the way
 *  to the ones that change which words you can write */
export const CHALLENGE_WEIGHT: Record<MechanicKey, number> = {
  // A letter that doesn't move
  still: 1,
  // Only the words already found, seen by their first letter
  first: 1,
  // A letter black at a time: the next shuffle, another one
  dark: 2,
  // Read backwards, but it's all there
  mirrored: 2,
  // The list's letters, off now and then
  lightning: 2,
  // A letter that spoils every word with it, and one to guess
  fake: 3,
  hidden: 3,
};
export const fateWeight = (pick: string) =>
  fateSet(pick).reduce((n, m) => n + CHALLENGE_WEIGHT[m], 0);

/** Every group of n challenges of the pool */
const groupsOf = (pool: MechanicKey[], n: number): MechanicKey[][] =>
  n === 0
    ? [[]]
    : pool.flatMap((m, i) => groupsOf(pool.slice(i + 1), n - 1).map((rest) => [m, ...rest]));

/** Destino: the two sets of challenges offered for this floor, the easy one
 *  (as many as the floor would draw, at least one) and the hard one (as many
 *  or one more), always harder by weight: 2 to 4 more, so it is worth
 *  thinking about; with different challenges as far as there are (none fit:
 *  []) */
export const fateOptions = (
  floor: number,
  e: BabelEffects,
  rand: () => number = Math.random,
  difficulty: Difficulty = "easy",
): string[] => {
  const pool = poolFor(floor).filter(
    (m) => !e.removeMechanics.includes(m) && !e.forceMechanics.includes(m),
  );
  if (pool.length < 2) return [];
  // (one left out at least, so the hard one can have it)
  const n = Math.max(1, Math.min(pool.length - 1, challengeCount(floor, difficulty, e, rand)));
  const join = (set: MechanicKey[]) => [...set].sort().join(FATE_JOIN);
  const hard = [...groupsOf(pool, n), ...groupsOf(pool, n + 1)];
  const pairs = groupsOf(pool, n).flatMap((a) =>
    hard.map((b) => ({
      a: join(a),
      b: join(b),
      gap: fateWeight(join(b)) - fateWeight(join(a)),
      shared: b.filter((m) => a.includes(m)).length,
    })),
  );
  const good = pairs.filter((p) => p.gap >= 2 && p.gap <= 4);
  // (adding any challenge makes it harder: there is always one)
  const some = good.length ? good : pairs.filter((p) => p.gap > 0);
  const least = Math.min(...some.map((p) => p.shared));
  const best = some.filter((p) => p.shared === least);
  const { a, b } = best[Math.floor(rand() * best.length)];
  return [a, b + FATE_HARD];
};

/** Challenges that can show up on each floor (more as the tower grows) */
export const challengePool = (floor: number): MechanicKey[] => poolFor(floor);
const poolFor = (floor: number): MechanicKey[] => {
  const pool: MechanicKey[] = ["still", "dark"];
  if (floor >= 5) pool.push("fake", "lightning");
  if (floor >= 7) pool.push("hidden", "mirrored");
  if (floor >= 9) pool.push("first");
  return pool;
};

/** Floors with a crossroads: in the antesala you choose the normal floor or
 *  its elite version (harder; a rare card and a bonus if you pass it) */
export const ELITE_FLOORS = [4, 8];

/** The floors a card was picked after: one, or more for the ones that can
 *  come again (a crown from each elite floor). Runs from before `taken` only
 *  kept the first; a relic taken twice can only be one from each elite */
export const takenFloors = (c: Pick<OwnedCard, "id" | "since" | "taken" | "count">): number[] =>
  c.taken ??
  (CARD_BY_ID[c.id]?.kind === "relic" && c.count === ELITE_FLOORS.length
    ? ELITE_FLOORS
    : c.since === undefined
      ? []
      : [c.since]);
/** Elite floor: goal × this, time × this, and its boss's power (see
 *  bosses.ELITE_RULES) */
export const ELITE_GOAL = 1.2;
/** …but a group's (three or more), whose goal is higher already, stops at
 *  this % of the board */
export const ELITE_GROUP_MAX = 88;
export const eliteGoalFactor = (objective: number, players = 1) =>
  players <= 2 ? ELITE_GOAL : Math.min(ELITE_GOAL, Math.max(1, ELITE_GROUP_MAX / Math.max(1, objective)));
export const ELITE_TIME = 0.85;
/** Which elite a floor is: 0 the first, 1 the second (−1: none) */
export const eliteTier = (floor: number) => ELITE_FLOORS.indexOf(floor);
/** A passed elite floor: its words' points × this */
export const ELITE_POINTS = 1.5;
/** …and its bonus comes this many times (it stacks) */
export const ELITE_BONUS_TIMES = 2;

/** This floor's challenges, with the cards applied */
export const drawFloorMechanics = (
  floor: number,
  difficulty: Difficulty,
  e: BabelEffects,
  rand: () => number = Math.random,
): Mechanics => {
  // Shield: one challenge less · Vértigo (negative): one more, never on the
  // boss's floor
  let count = challengeCount(floor, difficulty, e, rand);
  // Destino: the set chosen, exactly (and the pacts' ones)
  if (e.fatePick && !e.fateReject) {
    const mechanics: Mechanics = { ...NO_MECHANICS };
    for (const m of fateSet(e.fatePick)) mechanics[m] = true;
    for (const m of e.forceMechanics) mechanics[m] = true;
    return mechanics;
  }
  // (an old run's Destino: the one turned down never comes; the chosen one
  // always does)
  const fate = e.fatePick as MechanicKey;
  const pool = poolFor(floor).filter(
    (m) => !e.removeMechanics.includes(m) && m !== e.fateReject && m !== fate,
  );
  if (fate) count = Math.max(1, count);
  const picked: MechanicKey[] = fate ? [fate] : [];
  const left = [...pool];
  while (picked.length < count && left.length > 0) {
    const i = Math.floor(rand() * left.length);
    picked.push(left.splice(i, 1)[0]);
  }
  const mechanics: Mechanics = { ...NO_MECHANICS };
  for (const m of picked) mechanics[m] = true;
  // Pacts force theirs on every floor (the boss too)
  for (const m of e.forceMechanics) mechanics[m] = true;
  return mechanics;
};

/** El Apagón's floor (the boss, its elites): never one of these with it, they
 *  cover letters too (asked for by the user). Other challenges instead */
export const COVERS: MechanicKey[] = ["lightning", "dark", "hidden"];
export const swapCovers = (
  mechanics: Mechanics,
  floor: number,
  e: BabelEffects,
  rand: () => number = Math.random,
): Mechanics => {
  const out: Mechanics = { ...mechanics };
  const others = poolFor(floor).filter((m) => !COVERS.includes(m) && !out[m] && !e.removeMechanics.includes(m));
  for (const cover of COVERS) {
    if (!out[cover]) continue;
    out[cover] = false;
    // (low floors may have none left: one challenge less)
    if (others.length) out[others.splice(Math.floor(rand() * others.length), 1)[0]] = true;
  }
  return out;
};
