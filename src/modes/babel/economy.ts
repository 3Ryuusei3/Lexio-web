/**
 * BABEL coins, shop and score.
 */
import {
  CARD_BY_ID,
  CARDS,
  canUpgrade,
  conflictsWith,
  drawCard,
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
}

/** Coins for words found past the goal, at most this many per floor */
export const MAX_COINS_BEYOND_GOAL = 5;

/**
 * Coins for a floor passed: words past the goal (up to 5), 1 per 15 s left,
 * 2 for a perfect floor, and Bolsillo's share of the words found. Codicia
 * multiplies it. A normal floor gives some 3–6.
 */
export const floorCoins = (
  r: Omit<FloorResult, "coins" | "points" | "floor" | "boss">,
  e: BabelEffects,
): number => {
  const base =
    Math.min(MAX_COINS_BEYOND_GOAL, r.wordsBeyondGoal) +
    Math.floor(r.timeLeft / 15) +
    (r.perfect ? 2 : 0) +
    Math.floor(e.coinsPerWord * r.wordsFound);
  return Math.round(base * e.coinMultiplier);
};

/** Interés: coins at the start of a floor (at most 3) */
export const MAX_INTEREST = 3;
export const interestCoins = (coins: number, e: BabelEffects) =>
  e.interestPct > 0 ? Math.min(MAX_INTEREST, Math.floor((coins * e.interestPct) / 100)) : 0;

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
  | "card";

export interface ShopOffer {
  key: string;
  item: ShopItem;
  price: number;
  /** "card": the card sold */
  cardId?: string;
}

/** "Cambiar objetos": 2 the first time, then one more each time */
export const rerollPrice = (rerolls: number) => 2 + rerolls;
const CARD_PRICE: Record<Rarity, number> = { common: 6, rare: 9, epic: 13 };
export const ITEM_PRICE: Record<Exclude<ShopItem, "card">, number> = {
  extraLife: 10,
  freeze: 4,
  chest: 7,
  exorcist: 8,
  blacksmith: 8,
  sage: 5,
  magnifier: 5,
  ladder: 12,
  amulet: 6,
  swap: 5,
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

/** What the shop sells after `floor` (an extra life always; up to 4 more) */
export const generateShop = (
  floor: number,
  owned: OwnedCard[],
  e: BabelEffects,
  rand: () => number = Math.random,
): ShopOffer[] => {
  const price = (item: Exclude<ShopItem, "card">) => shopPrice(ITEM_PRICE[item], floor, e);
  const offer = (item: Exclude<ShopItem, "card">): ShopOffer => ({ key: item, item, price: price(item) });
  const offers: ShopOffer[] = [offer("extraLife")];
  const optional: ShopOffer[] = [offer("freeze"), offer("chest"), offer("magnifier"), offer("amulet")];
  if (ownedPacts(owned).length > 0) optional.push(offer("exorcist"));
  if (upgradableCards(owned).length > 0) optional.push(offer("blacksmith"));
  if (owned.length > 0) optional.push(offer("swap"));
  // Skipping a floor: never right before the boss
  if (floor < 9) optional.push(offer("ladder"));
  if (floor === 9) optional.push(offer("sage"));

  // Shuffle the optional ones and take up to 3
  const shuffled = [...optional].sort(() => rand() - 0.5).slice(0, 3);
  offers.push(...shuffled);

  // And a card to buy straight away
  const card = drawCard("advantage", owned, [], rand, { allowInstantNext: floor < 9 });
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
export const openChest = (
  owned: OwnedCard[],
  rand: () => number = Math.random,
): string | null => {
  if (rand() < 0.5) return null;
  const ownedIds = new Set(owned.map((o) => o.id));
  const clash = conflictsWith([...ownedIds]);
  // An advantage that acts now: not Tijeras (it waits for another card),
  // nor one that clashes with a card you have
  const epics = CARDS.filter(
    (c) =>
      c.kind === "advantage" &&
      c.rarity === "epic" &&
      !c.instant &&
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
export const COIN_VALUE = 5;
export const NO_ERRORS_BONUS = 1.1;

/** Points for the seconds left on a floor passed (the boss's count apart) */
export const floorTimeBonus = (r: Pick<FloorResult, "timeLeft" | "boss">) =>
  r.boss ? 0 : r.timeLeft * TIME_BONUS_PER_SECOND;

export interface ScoreBreakdown {
  letters: number;
  time: number;
  perfects: number;
  bet: number;
  boss: number;
  coins: number;
  subtotal: number;
  multiplier: number;
  noErrors: boolean;
  total: number;
}

export const computeScore = (
  floors: FloorResult[],
  coinsLeft: number,
  e: BabelEffects,
  errors: number,
): ScoreBreakdown => {
  let letters = 0;
  let time = 0;
  let perfects = 0;
  let bet = 0;
  let boss = 0;
  for (const f of floors) {
    letters += f.points;
    if (f.boss) {
      boss += BOSS_BONUS + f.timeLeft * BOSS_TIME_BONUS_PER_SECOND;
    } else {
      time += f.timeLeft * TIME_BONUS_PER_SECOND;
    }
    if (f.perfect) perfects += PERFECT_BONUS;
    if (e.perfectBet) bet += Math.round(f.points * (f.perfect ? 0.5 : -0.1));
  }
  const coins = coinsLeft * COIN_VALUE;
  const subtotal = Math.max(0, letters + time + perfects + bet + boss + coins);
  const noErrors = errors === 0 && floors.length > 0;
  const multiplier =
    Math.round(e.scoreMultiplier * (noErrors ? NO_ERRORS_BONUS : 1) * 100) / 100;
  return {
    letters,
    time,
    perfects,
    bet,
    boss,
    coins,
    subtotal,
    multiplier,
    noErrors,
    total: Math.round(subtotal * e.scoreMultiplier * (noErrors ? NO_ERRORS_BONUS : 1)),
  };
};
