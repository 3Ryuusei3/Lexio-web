/**
 * BABEL coins, shop and score.
 */
import { takenFloors } from "./floors";
import {
  CARD_BY_ID,
  CARDS,
  canUpgrade,
  computeEffects,
  conflictsWith,
  drawCard,
  finisherBonus,
  needsFamily,
  type BabelEffects,
  type OwnedCard,
  type Rarity,
} from "./cards";

// ── Coins ─────────────────────────────────────────────────────

export interface FloorResult {
  floor: number;
  /** Points of the words found (with the cards' multipliers) */
  points: number;
  /** Seconds left when the floor ended */
  timeLeft: number;
  wordsFound: number;
  /** Words found after reaching the goal */
  wordsBeyondGoal: number;
  perfect: boolean;
  /** Boss floor beaten */
  boss: boolean;
  coins: number;
  /** Points needed to pass it (boss: its life) */
  goal?: number;
  /** Words of 6+ letters found (Cosecha) */
  longWordsFound?: number;
  /** Apuesta on this floor: + its points if perfect, ÷1,5 if not */
  bet?: number;
  /** Apuesta: what the floor was multiplied (won) or divided (lost) by */
  betX?: number;
  /** Perfeccionista on this perfect floor: +25 % of its points */
  perfection?: number;
  /** A perfect elite or boss floor: half its points again */
  perfectElite?: number;
  /** Where the words' points came from (the floor's score screen) */
  pointsFrom?: FloorPointsFrom;
  /** The run's score (coins and pacts in) before and after this floor */
  scoreBefore?: number;
  scoreAfter?: number;
  /** Floor passed (a failed one that a life repeats is also recorded) */
  passed?: boolean;
  /** The event's extra floor (it doesn't count as climbing) */
  bonus?: boolean;
  /** The pacts' multiplier when it was played (pacts, crowns, Sacrificio):
   *  its points count with it, not with the ones taken later (older runs
   *  without it: the whole run × the multiplier at the end) */
  pactMultiplier?: number;
  /** What passing it adds to the run's multiplier (without it, a floor from
   *  before 1 January 2027: ×0,05) */
  climb?: number;
  /** Challenges it had (Coleccionista) */
  challenges?: number;
  /** What the cards that multiply a whole floor added (Rayo, Justo,
   *  Equilibrista, Fénix, A toda prisa), and card by card */
  cardBonus?: number;
  cardBonusBy?: Record<string, number>;
  /** Seconds and coins each card gave (or took) on it (since 30 December
   *  2026: cardGains.ts) */
  secondsBy?: Record<string, number>;
  coinsBy?: Record<string, number>;
  /** Played as the elite floor of a crossroads, and the bonus it gave */
  elite?: boolean;
  eliteBonus?: string;
}

/** A floor's word points, split: the letters alone, what each card adds
 *  to the words (Vocales de oro, Lengua larga…) and what cards add on top
 *  (Combo, Remate). base + Σ cards + Σ extra = the floor's points */
export interface FloorPointsFrom {
  base: number;
  cards: Record<string, number>;
  extra: Record<string, number>;
}

/** Coins for words found past the goal (one per two), at most this many */
export const MAX_COINS_BEYOND_GOAL = 3;

/** Coins of a floor passed, piece by piece (the score screen shows them) */
/** Coins for every floor climbed, whatever happened in it */
export const CLIMB_COINS = 1;
/** Prisa mejorada: seconds left for its coins */
export const FAST_FINISH_S = 10;

export interface FloorCoinsParts {
  /** For climbing (always) */
  climb: number;
  /** One per two words past the goal (up to 3) */
  beyond: number;
  /** One per 20 s left */
  time: number;
  /** Two for a perfect floor */
  perfect: number;
  /** Bolsillo: a share of the words found */
  words: number;
  /** Cosecha: per word of 6+ letters */
  longWords: number;
  /** Prisa mejorada: passed with 10 s or more left */
  fast: number;
  /** Reloj roto mejorado: every floor passed */
  steady: number;
  /** Coleccionista: per challenge of the floor */
  challenges: number;
  /** Codicia (and the like) multiply it all */
  multiplier: number;
  total: number;
}

/**
 * Coins for a floor passed: one for climbing, one per two words past the
 * goal (up to 3), 1 per 20 s left, 2 for a perfect floor, and Bolsillo's
 * share of the words found. Codicia multiplies it. A normal floor gives
 * some 3–5.
 */
export const floorCoinsParts = (
  r: Omit<FloorResult, "coins" | "points" | "floor" | "boss">,
  e: BabelEffects,
): FloorCoinsParts => {
  const parts = {
    climb: CLIMB_COINS,
    beyond: Math.min(MAX_COINS_BEYOND_GOAL, Math.floor(r.wordsBeyondGoal / 2)),
    time: e.noTimeReward ? 0 : Math.floor((r.timeLeft * (e.timeRewardShare ?? 1)) / 20),
    perfect: r.perfect ? 2 : 0,
    words: Math.floor(e.coinsPerWord * r.wordsFound),
    longWords: e.coinsPerLongWord * (r.longWordsFound ?? 0),
    fast:
      (r.timeLeft >= FAST_FINISH_S ? e.fastFinishCoins : 0) +
      (e.boltCoins && r.timeLeft >= e.boltSeconds ? e.boltCoins : 0),
    steady: e.floorPassCoins,
    challenges: e.collectorCoins * (r.challenges ?? 0),
  };
  const sum =
    parts.climb +
    parts.beyond +
    parts.time +
    parts.perfect +
    parts.words +
    parts.longWords +
    parts.fast +
    parts.steady +
    parts.challenges;
  return { ...parts, multiplier: e.coinMultiplier, total: Math.round(sum * e.coinMultiplier) };
};

export const floorCoins = (
  r: Omit<FloorResult, "coins" | "points" | "floor" | "boss">,
  e: BabelEffects,
): number => floorCoinsParts(r, e).total;

/** Coins the words give while a floor is played (Bolsillo, Cosecha), as
 *  the purse shows them live; the rest comes when the floor ends */
export const wordCoins = (wordsFound: number, longWordsFound: number, e: BabelEffects) =>
  Math.round(
    (Math.floor(e.coinsPerWord * wordsFound) + e.coinsPerLongWord * longWordsFound) *
      e.coinMultiplier,
  );

/** Apuesta: a perfect floor doubles its word points, any other loses 10 % */
export const BET_WIN = 1;
import { BET_LOSS } from "./cards";
export { BET_LOSS };
export const floorBet = (points: number, perfect: boolean, win = BET_WIN, loss = BET_LOSS) =>
  Math.round(points * (perfect ? win : -loss));

/** Interés: coins at the start of a floor (at least 1 if you have any, at
 *  most 15) */
export const MAX_INTEREST = 15;
export const interestCoins = (coins: number, e: BabelEffects) =>
  e.interestPct > 0 && coins > 0
    ? Math.min(MAX_INTEREST, Math.max(1, Math.floor((coins * e.interestPct) / 100)))
    : 0;

// ── Shop ──────────────────────────────────────────────────────

export type ShopItem =
  | "extraLife"
  | "exorcist"
  | "blacksmith"
  | "chest"
  | "sage"
  | "freeze"
  | "magnifier"
  | "ladder"
  | "amulet"
  | "swap"
  | "jackpot"
  | "wildcard"
  | "umbrella"
  | "card";

export interface ShopOffer {
  key: string;
  item: ShopItem;
  price: number;
  /** "card": the card sold */
  cardId?: string;
  /** VIDA EXTRA: not the first one of the run (it costs more) */
  again?: boolean;
}

/** "Cambiar objetos": 3 the first time, then one more each time */
export const rerollPrice = (rerolls: number, e?: BabelEffects) =>
  // Tienda cara mejorada: the first one of each shop is free
  rerolls === 0 && e?.freeReroll ? 0 : 3 + rerolls;
const CARD_PRICE: Record<Rarity, number> = { common: 7, rare: 10, epic: 15 };
export const ITEM_PRICE: Record<Exclude<ShopItem, "card">, number> = {
  extraLife: 16,
  freeze: 5,
  chest: 9,
  exorcist: 10,
  blacksmith: 10,
  sage: 6,
  magnifier: 6,
  ladder: 14,
  amulet: 12,
  swap: 6,
  jackpot: 7,
  wildcard: 12,
  umbrella: 8,
};
/** VIDA EXTRA once the run has bought one already (30 in the shop after 9,
 *  where it can only be then: one a shop) */
export const NEXT_LIFE_PRICE = 24;
/** The extra life after a reroll: this often… */
export const SHOP_LIFE_CHANCE = 0.75;
/** …and in the last shop (fresh or rerolled) without life cards */
export const SHOP_LIFE_CHANCE_LOW = 0.5;
/** Life cards that keep the last shop's life as usual */
export const SHOP_LIFE_HEARTS = 2;
/** The life cards: CORAZONES' before it went into AVARO (December 2026),
 *  by id, since their family no longer tells them apart (retired ones
 *  included: old runs) */
export const LIFE_CARDS = [
  "secondLife",
  "calm",
  "sacrifice",
  "relicHeart",
  "relicTotem",
  "noLives",
  "stoneheart",
  "transfusion",
  "phoenix",
  "bloodletting",
  "lionheart",
  "clean",
];

/** How likely the shop's VIDA EXTRA is: always in a fresh first shop; 75 %
 *  after a reroll; in the last shop 75 % with 2 life cards, else 50 % */
export const shopLifeChance = (owned: OwnedCard[], floor: number, rerolled: boolean) => {
  if (floor >= 9) {
    const hearts = owned.filter((o) => LIFE_CARDS.includes(o.id)).length;
    return hearts >= SHOP_LIFE_HEARTS ? SHOP_LIFE_CHANCE : SHOP_LIFE_CHANCE_LOW;
  }
  return rerolled ? SHOP_LIFE_CHANCE : 1;
};
/** The second shop (after floor 9) costs this much more */
export const LATE_SHOP_FACTOR = 1.25;

/** What the Herrero (and the event) can improve: advantages that can be
 *  and every pact */
export const upgradableCards = (owned: OwnedCard[]) => owned.filter(canUpgrade);

export const ownedPacts = (owned: OwnedCard[]) =>
  owned.filter((o) => CARD_BY_ID[o.id]?.kind === "pact");

/** A price in this shop: later shop dearer, Tienda cara ×2 */
export const shopPrice = (base: number, floor: number, e: BabelEffects) =>
  Math.round(base * (floor >= 9 ? LATE_SHOP_FACTOR : 1) * e.shopPriceFactor);

/** Offers in a shop: an extra life, 2 items and a card */
export const SHOP_ITEMS = 2;
/** How often the shop's card is a pact (otherwise an advantage) */
export const SHOP_PACT_CHANCE = 0.35;

/** The key that says an offer was already seen in the run ("freeze",
 *  "card:lantern") */
export const offerSeenKey = (o: ShopOffer) => (o.cardId ? `card:${o.cardId}` : o.item);

/**
 * What the shop sells after `floor`: an extra life (one a shop: `lifeChance`
 * 0 once it is bought), 2 items and a
 * card (an advantage, sometimes a pact). What the run has not seen yet
 * (`seen`: offerSeenKey of earlier shops and rerolls) comes first.
 */
export const generateShop = (
  floor: number,
  owned: OwnedCard[],
  e: BabelEffects,
  rand: () => number = Math.random,
  seen: string[] = [],
  /** How likely VIDA EXTRA is (shopLifeChance), and the ones the run has
   *  bought already */
  opts: { lifeChance?: number; livesBought?: number; exclude?: string[] } = {},
): ShopOffer[] => {
  const price = (item: Exclude<ShopItem, "card">) => shopPrice(ITEM_PRICE[item], floor, e);
  const offer = (item: Exclude<ShopItem, "card">): ShopOffer => ({
    key: item,
    item,
    price: price(item),
  });
  // Sin red: lives are no use, one more item instead
  // (Corazón roto: no lives, unless improved: then they become points)
  const lives = (!e.noLives || e.livesToPoints > 0) && rand() < (opts.lifeChance ?? 1);
  const life: ShopOffer = opts.livesBought
    ? { ...offer("extraLife"), price: shopPrice(NEXT_LIFE_PRICE, floor, e), again: true }
    : offer("extraLife");
  const offers: ShopOffer[] = lives ? [life] : [];
  const optional: ShopOffer[] = [
    offer("freeze"),
    offer("chest"),
    offer("magnifier"),
    offer("jackpot"),
    offer("umbrella"),
  ];
  // Comodín: never right before the last choice (after 9 none is left)
  if (floor < 9) optional.push(offer("wildcard"));
  if (ownedPacts(owned).length > 0) optional.push(offer("exorcist"));
  if (upgradableCards(owned).length > 0) optional.push(offer("blacksmith"));
  if (owned.some((o) => !CARD_BY_ID[o.id]?.instant)) optional.push(offer("swap"));
  // Skipping a floor: never right before the boss
  if (floor < 9) optional.push(offer("ladder"));
  if (floor === 9) optional.push(offer("sage"));

  // Shuffled, the ones not seen yet first
  const seenSet = new Set(seen);
  // (Amuleto: a relic now, after the first elite floor)
  const shuffled = optional
    .map((o) => ({
      o,
      k: (seenSet.has(o.key) ? 1 : 0) + rand() * 0.99,
    }))
    .sort((a, b) => a.k - b.k)
    .map(({ o }) => o)
    .slice(0, SHOP_ITEMS + (lives ? 0 : 1));
  offers.push(...shuffled);

  // And a card to buy straight away (one not seen yet if there is any)
  const kind = rand() < SHOP_PACT_CHANCE ? "pact" : "advantage";
  const seenCards = [
    ...seen.filter((k) => k.startsWith("card:")).map((k) => k.slice(5)),
    ...(opts.exclude ?? []),
  ];
  const draw = (k: "pact" | "advantage", exclude: string[]) =>
    drawCard(k, owned, exclude, rand, { allowInstantNext: floor < 9, floor });
  const card =
    draw(kind, seenCards) ??
    draw(kind === "pact" ? "advantage" : "pact", seenCards) ??
    // (all seen: again, but never one that can't be here)
    draw(kind, opts.exclude ?? []);
  if (card)
    offers.push({
      key: `card:${card.id}`,
      item: "card",
      price: shopPrice(CARD_PRICE[card.rarity], floor, e),
      cardId: card.id,
    });
  return offers;
};

/** Mysterious chest: an epic advantage half of the times, nothing otherwise */
export const openChest = (owned: OwnedCard[], rand: () => number = Math.random): string | null => {
  if (rand() < 0.5) return null;
  const ownedIds = new Set(owned.map((o) => o.id));
  const clash = conflictsWith([...ownedIds]);
  // An advantage that acts now: not Tijeras (it waits for another card),
  // nor one that clashes with a card you have
  const epics = CARDS.filter(
    (c) =>
      c.kind === "advantage" &&
      !c.eventOnly &&
      c.rarity === "epic" &&
      !c.instant &&
      // (a finisher needs its family: it only comes in a choice)
      !needsFamily(c.id) &&
      !ownedIds.has(c.id) &&
      !clash.has(c.id),
  );
  if (epics.length === 0) return null;
  return epics[Math.floor(rand() * epics.length)].id;
};

// ── Score ─────────────────────────────────────────────────────

export const TIME_BONUS_PER_SECOND = 2;
export const PERFECT_BONUS = 50;
export const BOSS_BONUS = 200;
/** Beating the boss: its seconds left count like any floor's, so going on
 *  for more words can pay off */
export const BOSS_TIME_BONUS_PER_SECOND = 2;
/** Each coin left at the end (players kept 12–40 unspent: saving paid
 *  too well; coins earned give points already) */
export const COIN_VALUE = 3;
/** Every coin earned on a floor gives points too (spending it later
 *  doesn't take them away): saving and spending are both a strategy */
export const COIN_EARN_POINTS = 3;
/** Climbing a floor: 10 points × the floor (10, 20, 30… 100 the boss) */
export const CLIMB_POINTS = 10;

/** Points for having climbed this floor (passed floors only) */
export const floorClimbPoints = (
  r: Pick<FloorResult, "floor" | "passed" | "timeLeft" | "bonus">,
  e: BabelEffects,
) => (!r.bonus && (r.passed ?? r.timeLeft > 0) ? CLIMB_POINTS * r.floor * e.climbPointsFactor : 0);

/** Points for the coins earned on a floor */
export const floorCoinPoints = (r: Pick<FloorResult, "coins">, e: BabelEffects) =>
  r.coins * (COIN_EARN_POINTS + e.coinPointsBonus);

/** A perfect floor's bonus (Perfeccionista multiplies it) */
export const perfectBonus = (e: BabelEffects) => PERFECT_BONUS * e.perfectBonusFactor;
/** A perfect elite or boss floor: this share of its points on top */
export const PERFECT_ELITE_SHARE = 0.5;

/** A passed floor's points before Perfeccionista's and Apuesta's share:
 *  words, climbing, coins earned, seconds left and the perfect bonus */
export const floorBasePoints = (r: FloorResult, e: BabelEffects) =>
  r.points +
  floorClimbPoints(r, e) +
  floorCoinPoints(r, e) +
  (r.boss ? 0 : floorTimeBonus(r, e)) +
  (r.perfect ? perfectBonus(e) : 0);

/** Perfeccionista: a perfect floor's points × its multiplier, as points */
export const floorPerfection = (r: FloorResult, e: BabelEffects) =>
  r.perfect && e.perfectFloorMultiplier !== 1
    ? Math.round(floorBasePoints(r, e) * (e.perfectFloorMultiplier - 1))
    : 0;
export const NO_ERRORS_BONUS = 1.1;
/** Every floor passed adds this much to the run's multiplier (for the
 *  whole run: the floors before it too). ×0,05 while MODO LEXIO had its
 *  HIPER; without it, runs with no LEXIO card gave too little (the user;
 *  simulated with the sooner bar: ×0,1 gave up to 45 % more than before).
 *  Each floor keeps its own (`climb`): the runs before don't change */
export const CLIMB_MULTIPLIER = 0.08;
/** …of the floors played before that */
export const OLD_CLIMB_MULTIPLIER = 0.05;

/** A run saved before each floor kept its pacts' multiplier: it counts the
 *  old way (the pacts of the end on every floor, ×0,05 a floor) */
export const legacyScore = (floors: FloorResult[]) =>
  floors.some((f) => f.pactMultiplier === undefined);

/** Floors passed (older results without the flag: those with time left) */
const passedFloors = (floors: FloorResult[]) =>
  floors.filter((f) => !f.bonus && (f.passed ?? f.timeLeft > 0));
export const floorsPassed = (floors: FloorResult[]) => passedFloors(floors).length;

/** What the floors passed add to the multiplier: ×0,08 each (Viento a
 *  favor more), for the whole run */
export const climbMultiplier = (floors: FloorResult[], e: BabelEffects) =>
  Math.round(
    passedFloors(floors).reduce((n, f) => n + (f.climb ?? OLD_CLIMB_MULTIPLIER) + e.climbMultiplierBonus, 0) * 100,
  ) / 100;

/** The run's multiplier now: the pacts you have plus the floors passed (the
 *  coins left at the end count with it; older runs: every floor too) */
export const runMultiplier = (floors: FloorResult[], e: BabelEffects) =>
  Math.round((e.scoreMultiplier + climbMultiplier(floors, e)) * 100) / 100;

/** A floor's multiplier: the pacts it was played with plus the floors
 *  passed (older runs: the run's) */
export const floorMultiplier = (f: FloorResult, floors: FloorResult[], e: BabelEffects) =>
  f.pactMultiplier === undefined || legacyScore(floors)
    ? runMultiplier(floors, e)
    : Math.round((f.pactMultiplier + climbMultiplier(floors, e)) * 100) / 100;

/** One of the things a multiplier is made of: `id` is a card's, or base (the
 *  ×1 it starts from) · climb (the floors passed, `n`) · other */
export interface MultiplierPart {
  id: string;
  add: number;
  n?: number;
}

/** What makes up a floor's multiplier (no floor: the run's now). They always
 *  add up to it: what no card explains on its own (Corazón de piedra and
 *  Lingote depend on the lives and coins that floor started with) goes to
 *  that card, or to "other" */
export const multiplierParts = (
  cards: OwnedCard[],
  floors: FloorResult[],
  f?: FloorResult,
): MultiplierPart[] => {
  const round = (x: number) => Math.round(x * 100) / 100;
  const e = computeEffects(cards);
  const own = f && f.pactMultiplier !== undefined && !legacyScore(floors) ? f : null;
  // (the ones taken before that floor)
  // (with two crowns, only the ones there were on that floor)
  const had = own
    ? cards
        .filter((c) => (c.since ?? 0) < own.floor)
        .map((c) => {
          const floorsTaken = takenFloors(c);
          return c.count && c.count === floorsTaken.length
            ? { ...c, count: floorsTaken.filter((n) => n < own.floor).length }
            : c;
        })
    : cards;
  const parts = had
    .map((c) => ({
      id: c.id,
      add: round(finisherBonus(had, c.id) || computeEffects([c]).scoreMultiplier - 1),
    }))
    .filter((p) => p.add);
  const rest = round((own?.pactMultiplier ?? e.scoreMultiplier) - 1 - parts.reduce((s, p) => s + p.add, 0));
  if (rest) {
    const id = had.find((c) => c.id === "stoneheart" || c.id === "ingot")?.id ?? "other";
    parts.push({ id, add: rest });
  }
  const climb = climbMultiplier(floors, e);
  return [
    { id: "base", add: 1 },
    ...(climb ? [{ id: "climb", add: climb, n: floorsPassed(floors) }] : []),
    ...parts.sort((a, b) => b.add - a.add),
  ];
};

/** Points for the seconds left on a floor passed (the boss's count apart) */
export const floorTimeBonus = (
  r: Pick<FloorResult, "timeLeft" | "boss">,
  e?: Pick<BabelEffects, "noTimeReward"> & Partial<Pick<BabelEffects, "timeRewardShare">>,
) =>
  r.boss || e?.noTimeReward
    ? 0
    : Math.round(r.timeLeft * TIME_BONUS_PER_SECOND * (e?.timeRewardShare ?? 1));

export interface ScoreBreakdown {
  letters: number;
  /** Floors climbed (10, 20, 30…) */
  climb: number;
  /** Coins earned on the floors (3 points each) */
  coinsEarned: number;
  time: number;
  perfects: number;
  bet: number;
  /** Cards that multiply a whole floor (Rayo, Justo, Equilibrista, Fénix,
   *  A toda prisa) */
  cards: number;
  boss: number;
  coins: number;
  subtotal: number;
  /** The multiplier all the points got, on average (each floor has its
   *  own: its pacts then), with the +10 % without errors */
  multiplier: number;
  noErrors: boolean;
  total: number;
}

/**
 * The run's points so far, as shown during the run: every floor's points ×
 * its multiplier (the pacts it was played with and the floors passed).
 * Coins (spendable until the end) and the no-errors bonus are added only in
 * the final score (computeScore).
 */
/** What multiplies or takes from a floor's points once it is over, or only in
 *  the run's (MODO LEXIO and its cards, Austero, Fiebre): its goal didn't see it */
const OUT_OF_GOAL = ["bonusFloor", "hotFloor", "eliteFloor", "fate", "lexio", "rewind", "frenzy", "austere", "fever"];

/** The points a floor made towards its goal */
export const goalPoints = (r: FloorResult): number =>
  r.points - OUT_OF_GOAL.reduce((n, id) => n + (r.pointsFrom?.extra[id] ?? 0), 0);

/** All a floor's points, before its multiplier */
export const floorOwnPoints = (f: FloorResult, e: BabelEffects): number =>
  f.points +
  (f.boss ? BOSS_BONUS + f.timeLeft * BOSS_TIME_BONUS_PER_SECOND : floorTimeBonus(f, e)) +
  (f.perfect ? perfectBonus(e) + (f.perfection ?? 0) + (f.perfectElite ?? 0) : 0) +
  floorClimbPoints(f, e) +
  floorCoinPoints(f, e) +
  (f.bet ?? 0) +
  (f.cardBonus ?? 0);

export const runPoints = (floors: FloorResult[], e: BabelEffects): number =>
  computeScore(floors, 0, e, 1).total;

export const computeScore = (
  floors: FloorResult[],
  coinsLeft: number,
  e: BabelEffects,
  errors: number,
): ScoreBreakdown => {
  let letters = 0;
  let climb = 0;
  let coinsEarned = 0;
  let time = 0;
  let perfects = 0;
  let bet = 0;
  let cards = 0;
  let boss = 0;
  // Each floor × its own multiplier (the pacts it was played with)
  let weighted = 0;
  for (const f of floors) {
    letters += f.points;
    if (f.boss) {
      boss += BOSS_BONUS + f.timeLeft * BOSS_TIME_BONUS_PER_SECOND;
    } else {
      time += floorTimeBonus(f, e);
    }
    if (f.perfect) perfects += perfectBonus(e) + (f.perfection ?? 0) + (f.perfectElite ?? 0);
    climb += floorClimbPoints(f, e);
    coinsEarned += floorCoinPoints(f, e);
    // Apuesta: counted floor by floor, from when the card was taken
    bet += f.bet ?? 0;
    cards += f.cardBonus ?? 0;
    weighted += floorOwnPoints(f, e) * floorMultiplier(f, floors, e);
  }
  // (Tesoro enterrado: ×2 each)
  const coins = coinsLeft * COIN_VALUE * e.coinValueFactor;
  const subtotal = Math.max(
    0,
    letters + climb + coinsEarned + time + perfects + bet + cards + boss + coins,
  );
  const noErrors = errors === 0 && floors.length > 0;
  const runMult = runMultiplier(floors, e);
  const product = Math.max(0, weighted + coins * runMult) * (noErrors ? NO_ERRORS_BONUS : 1);
  const multiplier = subtotal > 0 ? Math.round((product / subtotal) * 100) / 100 : 1;
  return {
    letters,
    climb,
    coinsEarned,
    time,
    perfects,
    bet,
    cards,
    boss,
    coins,
    subtotal,
    multiplier,
    noErrors,
    total: Math.round(product),
  };
};
