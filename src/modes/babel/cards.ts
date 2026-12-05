/**
 * BABEL cards. After each floor the player picks 1 of 3: at least an
 * advantage (ventaja) and a pact (pacto: harder, but multiplies the score).
 * Every card is data; its effect is folded into BabelEffects, which the
 * floor setup, the game screen and the scoring read.
 */
import type { MechanicKey } from "../types";

export type CardKind = "advantage" | "pact";
export type Rarity = "common" | "rare" | "epic";

export interface BabelEffects {
  /** Seconds added to every floor */
  timeBonus: number;
  /** Goal: % points added (negative = easier) */
  objectiveDelta: number;
  /** Floor time multiplier (Prisa: 0.8) */
  timeFactor: number;
  vowelMultiplier: number;
  /** 4-letter words */
  shortWordMultiplier: number;
  /** Shorter words don't count (Lengua larga: 5) */
  minWordLength: number;
  /** Share of the time left carried to the next floor */
  carryOverShare: number;
  secondsPerWord: number;
  /** Words of 7+ letters */
  secondsLongWord: number;
  /** 3 words within 10 s */
  streakSeconds: number;
  /** Seconds lost per wrong word */
  wrongWordPenalty: number;
  removeMechanics: MechanicKey[];
  forceMechanics: MechanicKey[];
  /** Challenges less on each floor (Escudo: 1, mejorado 2) */
  shield: number;
  /** The challenge letters show as they are this % earlier */
  revealBonusPct: number;
  extraLetters: number;
  /** Coins per word found (Bolsillo: 1/3, mejorado 1/2) */
  coinsPerWord: number;
  coinMultiplier: number;
  hideWordLengths: boolean;
  noShuffle: boolean;
  /** Perfect floor +50 % of its points, otherwise −10 % */
  perfectBet: boolean;
  noShop: boolean;
  /** The pacts' multipliers, added up (1 + each one's extra) */
  scoreMultiplier: number;
  /** Seconds the clock doesn't run at the start of each floor (Calma) */
  calmSeconds: number;
  /** First letters of the longest word that show (Pista: 1, mejorada 2) */
  hint: number;
  /** % of the coins you have, at the start of each floor (Interés) */
  interestPct: number;
  /** Shop prices × this (Tienda cara) */
  shopPriceFactor: number;
  /** Seconds less on each floor than on the one before (Cansancio) */
  fatigueSeconds: number;
  /** Floor Cansancio was picked on (it counts from there) */
  fatigueSince: number;
  /** Words of 6+ letters (Erudito) */
  longWordMultiplier: number;
  /** Each word in a row without a mistake +1 point more, up to this (Combo) */
  comboCap: number;
  /** Words in the last 10 s count double (Remate) */
  finale: boolean;
  /** Coins per word of 6+ letters (Cosecha) */
  coinsPerLongWord: number;
  /** The first 3 words of each floor give these seconds (Arranque) */
  kickoffSeconds: number;
  /** The clock shows no seconds (Reloj roto) */
  hideClock: boolean;
  /** Every N ms a found word is covered again (Ladrón) */
  thiefEveryMs: number;
  /** Letters shuffle by themselves every N ms (Remolino) */
  shuffleEveryMs: number;
  /** Coins lost when each floor starts (Hipoteca) */
  coinsPerFloor: number;
  /** Extra lives don't work (Sin red) */
  noLives: boolean;
  /** No boss blackouts (Linterna mejorada) */
  noBlackout: boolean;
  /** Points for each floor climbed (10, 20, 30…) × this (Escalador) */
  climbPointsFactor: number;
  /** Points more per coin earned (Hucha) */
  coinPointsBonus: number;
  /** Perfect floor bonus × this (Perfeccionista) */
  perfectBonusFactor: number;
  /** The seconds left give no points nor coins (Sin propina) */
  noTimeReward: boolean;
  /** More multiplier per floor passed (Viento a favor) */
  climbMultiplierBonus: number;
  /** More special tiles on each floor that has them (bonus) */
  extraTiles: number;
}

export const BASE_EFFECTS: BabelEffects = {
  timeBonus: 0,
  objectiveDelta: 0,
  timeFactor: 1,
  vowelMultiplier: 1,
  shortWordMultiplier: 1,
  minWordLength: 4,
  carryOverShare: 0,
  secondsPerWord: 0,
  secondsLongWord: 0,
  streakSeconds: 0,
  wrongWordPenalty: 0,
  removeMechanics: [],
  forceMechanics: [],
  shield: 0,
  revealBonusPct: 0,
  extraLetters: 0,
  coinsPerWord: 0,
  coinMultiplier: 1,
  hideWordLengths: false,
  noShuffle: false,
  perfectBet: false,
  noShop: false,
  scoreMultiplier: 1,
  calmSeconds: 0,
  hint: 0,
  interestPct: 0,
  shopPriceFactor: 1,
  fatigueSeconds: 0,
  fatigueSince: 0,
  longWordMultiplier: 1,
  comboCap: 0,
  finale: false,
  coinsPerLongWord: 0,
  kickoffSeconds: 0,
  hideClock: false,
  thiefEveryMs: 0,
  shuffleEveryMs: 0,
  coinsPerFloor: 0,
  noLives: false,
  noBlackout: false,
  climbPointsFactor: 1,
  coinPointsBonus: 0,
  perfectBonusFactor: 1,
  noTimeReward: false,
  extraTiles: 0,
  climbMultiplierBonus: 0,
};

export interface CardDefinition {
  id: string;
  kind: CardKind;
  rarity: Rarity;
  /** Score multiplier (pacts) */
  multiplier?: number;
  /** Advantages that can be improved once (Herrero, evento). Every pact
   *  can be: its multiplier goes up (PACT_UPGRADE) */
  upgradable?: boolean;
  /** Applied when picked (not an ongoing effect) */
  instant?: "extraLife" | "echo" | "scissors";
  /** Coins given when picked (Hipoteca) */
  coinsOnPick?: number;
  /** Has a number Eco can double (advantages) or Tijeras can halve (pacts) */
  scalable?: boolean;
  /** Only an event gives it (never offered nor sold) */
  eventOnly?: boolean;
  /** An elite floor's bonus: given at random, stacks (k = how many), shown
   *  in its own BONUS list, never upgraded, swapped or cut */
  bonus?: boolean;
  /** `k`: ×2 with Eco, ×0.5 with Tijeras (a pact's punishment only) */
  apply(e: BabelEffects, upgraded: boolean, k: number): BabelEffects;
}

/** Sacrificio (event): each extra life given adds this to the multiplier */
export const EVENT_SACRIFICE = 0.3;

/** Elite floors' bonuses, each time you get one: +3 s a floor, −3 % goal,
 *  +1 coin a floor, +1 special tile, +10 % of the time left carried,
 *  +25 % points for climbing */
export const BONUS_SECONDS = 3;
export const BONUS_GOAL = 3;
export const BONUS_CARRY = 0.1;
export const BONUS_CLIMB = 0.25;
export const BONUS_IDS = [
  "bonusTime",
  "bonusGoal",
  "bonusCoins",
  "bonusTiles",
  "bonusCarry",
  "bonusClimb",
] as const;
export const isBonusCard = (id: string) => (BONUS_IDS as readonly string[]).includes(id);
/** What a bonus gives now (they stack: k times); its text's {{n}} */
export const bonusAmount = (id: string, k: number) =>
  id === "bonusTime"
    ? BONUS_SECONDS * k
    : id === "bonusGoal"
      ? BONUS_GOAL * k
      : id === "bonusCarry"
        ? Math.round(BONUS_CARRY * k * 100)
        : id === "bonusClimb"
          ? Math.round(BONUS_CLIMB * k * 100)
          : k;
/** The cards that can be picked to remove / improve / sell (no bonuses) */
export const listedCards = <T extends { id: string }>(cards: T[]): T[] =>
  cards.filter((c) => !isBonusCard(c.id));

/** A pact improved: its multiplier goes up this much (same punishment) */
export const PACT_UPGRADE = 0.15;

/** Cards that cancel each other: one is never offered if you have the other */
export const CONFLICTS: [string, string][] = [
  ["lantern", "blind"],
  ["shorties", "longTongue"],
  ["extraLetter", "stolen"],
  ["purist", "pricey"],
  ["whirlPact", "static"],
  ["noLives", "secondLife"],
  ["shield", "vertigo"],
];

const add = <K extends MechanicKey>(list: K[], key: K) =>
  list.includes(key) ? list : [...list, key];

export const CARDS: CardDefinition[] = [
  // ── Advantages ──────────────────────────────────────────────
  {
    id: "hourglass",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      timeBonus: e.timeBonus + (up ? 15 : 10) * k,
    }),
  },
  {
    id: "lowAim",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      objectiveDelta: e.objectiveDelta - (up ? 8 : 5) * k,
    }),
  },
  {
    id: "goldenVowels",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, vowelMultiplier: 1 + (up ? 2 : 1) * k }),
  },
  {
    id: "inheritance",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      carryOverShare: Math.min(1, (up ? 0.75 : 0.5) * k),
    }),
  },
  {
    id: "streak",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, streakSeconds: (up ? 5 : 3) * k }),
  },
  {
    id: "hawkEye",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({
      ...e,
      removeMechanics: up
        ? add(add(e.removeMechanics, "hidden"), "mirrored")
        : add(e.removeMechanics, "hidden"),
    }),
  },
  {
    id: "lantern",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({
      ...e,
      removeMechanics: add(e.removeMechanics, "dark"),
      noBlackout: e.noBlackout || up,
    }),
  },
  {
    id: "detector",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      revealBonusPct: Math.min(60, (up ? 45 : 30) * k),
    }),
  },
  {
    id: "shorties",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, shortWordMultiplier: 1 + (up ? 2 : 1) * k }),
  },
  {
    id: "longWords",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, secondsLongWord: (up ? 8 : 5) * k }),
  },
  {
    id: "secondLife",
    kind: "advantage",
    rarity: "epic",
    instant: "extraLife",
    scalable: true,
    apply: (e) => e,
  },
  {
    id: "pocket",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      coinsPerWord: e.coinsPerWord + (up ? 1 / 2 : 1 / 3) * k,
    }),
  },
  {
    id: "extraLetter",
    kind: "advantage",
    rarity: "epic",
    scalable: true,
    // (more letters, more words: the floor also gets a few more seconds)
    apply: (e, _up, k) => ({
      ...e,
      extraLetters: e.extraLetters + k,
      timeBonus: e.timeBonus + 8 * k,
    }),
  },
  {
    id: "magnet",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, secondsPerWord: (up ? 2 : 1) * k }),
  },
  {
    id: "shield",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    apply: (e, up) => ({ ...e, shield: e.shield + (up ? 2 : 1) }),
  },
  {
    id: "hint",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    apply: (e, up) => ({ ...e, hint: Math.max(e.hint, up ? 2 : 1) }),
  },
  {
    id: "interest",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, interestPct: (up ? 15 : 10) * k }),
  },
  {
    id: "calm",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({ ...e, calmSeconds: (up ? 8 : 5) * k }),
  },
  {
    id: "combo",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    apply: (e, up) => ({ ...e, comboCap: Math.max(e.comboCap, up ? 12 : 8) }),
  },
  {
    id: "finale",
    kind: "advantage",
    rarity: "rare",
    apply: (e) => ({ ...e, finale: true }),
  },
  {
    id: "harvest",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      coinsPerLongWord: e.coinsPerLongWord + (up ? 2 : 1) * k,
    }),
  },
  {
    id: "kickoff",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    apply: (e, up, k) => ({
      ...e,
      kickoffSeconds: e.kickoffSeconds + (up ? 8 : 5) * k,
    }),
  },
  {
    id: "scholar",
    kind: "advantage",
    rarity: "epic",
    apply: (e) => ({ ...e, longWordMultiplier: 2 }),
  },
  {
    id: "echo",
    kind: "advantage",
    rarity: "rare",
    instant: "echo",
    apply: (e) => e,
  },
  {
    id: "scissors",
    kind: "advantage",
    rarity: "epic",
    instant: "scissors",
    apply: (e) => e,
  },
  {
    id: "climber",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // The points for climbing each floor (10, 20, 30…) ×2 (mejorada ×3)
    apply: (e, up, k) => ({
      ...e,
      climbPointsFactor: e.climbPointsFactor + (up ? 2 : 1) * k,
    }),
  },
  {
    id: "piggyBank",
    kind: "advantage",
    rarity: "common",
    upgradable: true,
    scalable: true,
    // Every coin earned gives 5 points more (mejorada 8)
    apply: (e, up, k) => ({
      ...e,
      coinPointsBonus: e.coinPointsBonus + (up ? 8 : 5) * k,
    }),
  },
  {
    id: "perfectionist",
    kind: "advantage",
    rarity: "rare",
    upgradable: true,
    scalable: true,
    // A perfect floor's bonus ×2 (mejorada ×3)
    apply: (e, up, k) => ({
      ...e,
      perfectBonusFactor: e.perfectBonusFactor + (up ? 2 : 1) * k,
    }),
  },
  // Only from the event
  {
    // Viento a favor: every floor passed adds ×0,1 instead of ×0,05
    id: "tailwind",
    kind: "advantage",
    rarity: "rare",
    eventOnly: true,
    apply: (e) => ({ ...e, climbMultiplierBonus: e.climbMultiplierBonus + 0.05 }),
  },
  {
    // Sacrificio: the extra lives given, +0,3 to the multiplier each (k)
    id: "sacrifice",
    kind: "advantage",
    rarity: "epic",
    eventOnly: true,
    apply: (e, _up, k) => ({
      ...e,
      scoreMultiplier: Math.round((e.scoreMultiplier + EVENT_SACRIFICE * k) * 100) / 100,
    }),
  },
  // ── Bonuses (elite floors): small, they stack ─────────────────
  {
    id: "bonusTime",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({ ...e, timeBonus: e.timeBonus + BONUS_SECONDS * k }),
  },
  {
    id: "bonusGoal",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({ ...e, objectiveDelta: e.objectiveDelta - BONUS_GOAL * k }),
  },
  {
    id: "bonusCoins",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({ ...e, coinsPerFloor: e.coinsPerFloor - k }),
  },
  {
    id: "bonusTiles",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({ ...e, extraTiles: e.extraTiles + k }),
  },
  {
    id: "bonusCarry",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({
      ...e,
      carryOverShare: Math.min(1, Math.round((e.carryOverShare + BONUS_CARRY * k) * 100) / 100),
    }),
  },
  {
    id: "bonusClimb",
    kind: "advantage",
    rarity: "common",
    eventOnly: true,
    bonus: true,
    apply: (e, _up, k) => ({
      ...e,
      climbPointsFactor: Math.round((e.climbPointsFactor + BONUS_CLIMB * k) * 100) / 100,
    }),
  },
  // ── Pacts (their multiplier is never halved) ────────────────
  {
    id: "againstClock",
    kind: "pact",
    rarity: "common",
    // (−15 s is about −20 % of a floor, like Prisa)
    multiplier: 1.35,
    scalable: true,
    apply: (e, _up, k) => ({
      ...e,
      timeBonus: e.timeBonus - Math.round(15 * k),
    }),
  },
  {
    id: "greed",
    kind: "pact",
    rarity: "common",
    // (goal +10 % is a lot: the coins alone didn't pay for it)
    multiplier: 1.25,
    scalable: true,
    apply: (e, _up, k) => ({
      ...e,
      objectiveDelta: e.objectiveDelta + Math.round(10 * k),
      coinMultiplier: e.coinMultiplier * 1.5,
    }),
  },
  {
    id: "blind",
    kind: "pact",
    rarity: "common",
    multiplier: 1.25,
    apply: (e) => ({ ...e, forceMechanics: add(e.forceMechanics, "dark") }),
  },
  {
    id: "mirror",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.4,
    apply: (e) => ({ ...e, forceMechanics: add(e.forceMechanics, "mirrored") }),
  },
  {
    id: "static",
    kind: "pact",
    rarity: "common",
    multiplier: 1.15,
    apply: (e) => ({ ...e, noShuffle: true }),
  },
  {
    id: "silence",
    kind: "pact",
    rarity: "epic",
    multiplier: 1.5,
    apply: (e) => ({ ...e, hideWordLengths: true }),
  },
  {
    id: "glass",
    kind: "pact",
    rarity: "common",
    // (each mistake costs seconds: typing fast hurts, so it pays a lot)
    multiplier: 2,
    scalable: true,
    apply: (e, _up, k) => ({
      ...e,
      wrongWordPenalty: e.wrongWordPenalty + Math.max(1, Math.round(2 * k)),
    }),
  },
  {
    id: "longTongue",
    kind: "pact",
    rarity: "epic",
    // (the goal only counts the words that score, see useBabelFloor)
    // (early floors are mostly 4-letter words)
    multiplier: 1.75,
    apply: (e) => ({ ...e, minWordLength: 5 }),
  },
  {
    id: "bet",
    kind: "pact",
    rarity: "rare",
    multiplier: 1,
    apply: (e) => ({ ...e, perfectBet: true }),
  },
  {
    id: "forger",
    kind: "pact",
    rarity: "common",
    multiplier: 1.3,
    apply: (e) => ({ ...e, forceMechanics: add(e.forceMechanics, "fake") }),
  },
  {
    id: "hurry",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.35,
    scalable: true,
    apply: (e, _up, k) => ({ ...e, timeFactor: e.timeFactor * (1 - 0.2 * k) }),
  },
  {
    id: "purist",
    kind: "pact",
    rarity: "epic",
    multiplier: 1.6,
    apply: (e) => ({ ...e, noShop: true }),
  },
  {
    id: "brokenClock",
    kind: "pact",
    rarity: "common",
    multiplier: 1.15,
    apply: (e) => ({ ...e, hideClock: true }),
  },
  {
    id: "thiefPact",
    kind: "pact",
    rarity: "rare",
    // (the covered word goes dark, letters and all: you must find it again)
    multiplier: 1.75,
    scalable: true,
    // Tijeras: half the punishment, a word every 40 s
    apply: (e, _up, k) => ({ ...e, thiefEveryMs: Math.round(20000 / k) }),
  },
  {
    id: "whirlPact",
    kind: "pact",
    rarity: "common",
    multiplier: 1.2,
    scalable: true,
    apply: (e, _up, k) => ({ ...e, shuffleEveryMs: Math.round(6000 / k) }),
  },
  {
    id: "mortgage",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.2,
    coinsOnPick: 15,
    scalable: true,
    apply: (e, _up, k) => ({
      ...e,
      coinsPerFloor: e.coinsPerFloor + Math.round(3 * k),
    }),
  },
  {
    id: "noLives",
    kind: "pact",
    rarity: "epic",
    multiplier: 1.5,
    apply: (e) => ({ ...e, noLives: true }),
  },
  {
    id: "stolen",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.4,
    apply: (e) => ({ ...e, extraLetters: e.extraLetters - 1 }),
  },
  {
    id: "pricey",
    kind: "pact",
    rarity: "common",
    multiplier: 1.2,
    scalable: true,
    apply: (e, _up, k) => ({
      ...e,
      shopPriceFactor: e.shopPriceFactor * (1 + k),
    }),
  },
  {
    id: "fatigue",
    kind: "pact",
    rarity: "common",
    // (it adds up: from floor 2, the 9th has 21 s less)
    multiplier: 1.45,
    scalable: true,
    apply: (e, _up, k) => ({ ...e, fatigueSeconds: e.fatigueSeconds + 3 * k }),
  },
  {
    id: "noTip",
    kind: "pact",
    rarity: "common",
    multiplier: 1.2,
    // The seconds left give no points nor coins (the boss's still do)
    apply: (e) => ({ ...e, noTimeReward: true }),
  },
  {
    id: "vertigo",
    kind: "pact",
    rarity: "rare",
    multiplier: 1.35,
    // One challenge more on every floor but the boss's
    apply: (e) => ({ ...e, shield: e.shield - 1 }),
  },
];

export const CARD_BY_ID: Record<string, CardDefinition> = Object.fromEntries(
  CARDS.map((c) => [c.id, c]),
);

export interface OwnedCard {
  id: string;
  upgraded: boolean;
  /** ×2: picked with Eco · ×0.5: a pact picked with Tijeras */
  power?: number;
  /** Floor it was picked after (Cansancio counts from there) */
  since?: number;
  /** One-use cards (Segunda vida, Eco, Tijeras): how many you got… */
  count?: number;
  /** …and how many are used up (all used: shown crossed out) */
  spent?: number;
}

/** Cards that act once and stay in your hand as a reminder */
export const isInstant = (id: string) => !!CARD_BY_ID[id]?.instant;

/** One-use cards still to use (Segunda vida: lives left from it) */
export const unspent = (o: OwnedCard) => (o.count ?? 1) - (o.spent ?? 0);

/** The pact's multiplier, with its improvement */
export const cardMultiplier = (o: OwnedCard): number => {
  const m = CARD_BY_ID[o.id]?.multiplier ?? 1;
  return o.upgraded && CARD_BY_ID[o.id]?.kind === "pact"
    ? Math.round((m + PACT_UPGRADE) * 100) / 100
    : m;
};

/** Can it be improved (Herrero, evento)? Every pact, some advantages */
export const canUpgrade = (o: OwnedCard): boolean => {
  const c = CARD_BY_ID[o.id];
  return !!c && !o.upgraded && (c.kind === "pact" || !!c.upgradable);
};

/** Ids that clash with these cards (never offered together) */
export const conflictsWith = (ids: string[]): Set<string> => {
  const out = new Set<string>();
  for (const [a, b] of CONFLICTS) {
    if (ids.includes(a)) out.add(b);
    if (ids.includes(b)) out.add(a);
  }
  return out;
};

/** Every owned card folded into one set of effects */
export const computeEffects = (owned: OwnedCard[]): BabelEffects =>
  owned.reduce((e, o) => {
    const card = CARD_BY_ID[o.id];
    if (!card) return e;
    const next = card.apply(e, o.upgraded, o.power ?? 1);
    if (o.id === "fatigue" && !e.fatigueSince) next.fatigueSince = o.since ?? 0;
    // Pacts add up (×1,3 and ×1,4 → ×1,7), they don't multiply each other
    return card.kind === "pact"
      ? {
          ...next,
          scoreMultiplier: Math.round((next.scoreMultiplier + cardMultiplier(o) - 1) * 100) / 100,
        }
      : next;
  }, BASE_EFFECTS);

const RARITY_WEIGHT: Record<Rarity, number> = {
  common: 60,
  rare: 30,
  epic: 10,
};

/** Weighted pick of a card of this kind the player doesn't have yet */
export const drawCard = (
  kind: CardKind,
  owned: OwnedCard[],
  exclude: string[] = [],
  rand: () => number = Math.random,
  /** Eco / Tijeras only where another card comes after · rareOnly: no
   *  commons (the event's card) */
  opts: { allowInstantNext?: boolean; rareOnly?: boolean } = {},
): CardDefinition | null => {
  // (one-use cards can come again; what they did is done)
  const ownedIds = new Set(owned.filter((o) => !isInstant(o.id)).map((o) => o.id));
  // Nothing that would cancel a card you have (or one already offered)
  const clash = conflictsWith([...ownedIds, ...exclude]);
  const pool = CARDS.filter(
    (c) =>
      c.kind === kind &&
      !c.eventOnly &&
      (!opts.rareOnly || c.rarity !== "common") &&
      !ownedIds.has(c.id) &&
      !exclude.includes(c.id) &&
      !clash.has(c.id) &&
      (opts.allowInstantNext || (c.instant !== "echo" && c.instant !== "scissors")),
  );
  if (pool.length === 0) return null;
  const total = pool.reduce((s, c) => s + RARITY_WEIGHT[c.rarity], 0);
  let r = rand() * total;
  for (const c of pool) {
    r -= RARITY_WEIGHT[c.rarity];
    if (r <= 0) return c;
  }
  return pool[pool.length - 1];
};

/** Cards offered after a floor */
export const CHOICE_SIZE = 3;

/** The cards offered after a floor: an advantage, a pact and one more
 *  (usually an advantage). When one kind runs out, the other fills in. */
export const drawChoice = (
  owned: OwnedCard[],
  rand: () => number = Math.random,
  opts: {
    /** Amuleto: 4 cards, at least one rare or epic */
    amulet?: boolean;
    /** Eco / Tijeras can come (another choice comes after this one) */
    allowInstantNext?: boolean;
    /** An elite floor's card: only rare and epic ones */
    rareOnly?: boolean;
  } = {},
): string[] => {
  const size = opts.amulet ? CHOICE_SIZE + 1 : CHOICE_SIZE;
  const draw = { allowInstantNext: opts.allowInstantNext, rareOnly: opts.rareOnly };
  const picks: CardDefinition[] = [];
  const ids = () => picks.map((c) => c.id);
  const add = (kind: CardKind) => {
    const other: CardKind = kind === "advantage" ? "pact" : "advantage";
    const card =
      drawCard(kind, owned, ids(), rand, draw) ?? drawCard(other, owned, ids(), rand, draw);
    if (card) picks.push(card);
  };
  add("advantage");
  add("pact");
  while (picks.length < size) {
    const before = picks.length;
    add(rand() < 0.6 ? "advantage" : "pact");
    if (picks.length === before) break;
  }
  // Amuleto: if none is rare or better, the last one becomes a rare one
  if (opts.amulet && !picks.some((c) => c.rarity !== "common")) {
    const ownedIds = new Set(owned.filter((o) => !isInstant(o.id)).map((o) => o.id));
    const clash = conflictsWith([...ownedIds, ...ids()]);
    const rares = CARDS.filter(
      (c) =>
        c.rarity !== "common" &&
        !c.eventOnly &&
        !ownedIds.has(c.id) &&
        !ids().includes(c.id) &&
        !clash.has(c.id) &&
        (opts.allowInstantNext || (c.instant !== "echo" && c.instant !== "scissors")),
    );
    if (rares.length) picks[picks.length - 1] = rares[Math.floor(rand() * rares.length)];
  }
  return ids();
};

/** Points of a found word with the cards' multipliers */
export const babelWordPoints = (
  word: string,
  pointsPerLetter: Record<string, number>,
  e: BabelEffects,
): number => {
  if (word.length < e.minWordLength) return 0;
  const VOWELS = "aeiouáéíóú";
  const letters = word
    .split("")
    .reduce(
      (s, l) => s + (pointsPerLetter[l] ?? 0) * (VOWELS.includes(l) ? e.vowelMultiplier : 1),
      0,
    );
  const byLength =
    word.length === 4 ? e.shortWordMultiplier : word.length >= 6 ? e.longWordMultiplier : 1;
  return letters * byLength;
};
