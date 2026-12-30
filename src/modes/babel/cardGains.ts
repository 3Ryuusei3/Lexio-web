/**
 * BABEL: what each card was worth in a run (its end and the history show it).
 * The points are the ones the score would lose without that card: what it
 * added to the words and the floors, with each floor's multiplier, or, for
 * the ones that multiply (pacts, crowns, Estandarte), its share of the
 * multiplier on every floor it was there for. So they don't add up to the
 * score: a pact also multiplies what the other cards gave.
 */
import { CARD_BY_ID, computeEffects, sourceCard, type OwnedCard } from "./cards";
import {
  NO_ERRORS_BONUS,
  floorMultiplier,
  floorOwnPoints,
  floorsPassed,
  multiplierParts,
  runMultiplier,
  type FloorCoinsParts,
  type FloorResult,
  type ScoreBreakdown,
} from "./economy";

export interface CardGain {
  points: number;
  seconds: number;
  coins: number;
}

/** `by` with these too (never a 0) */
export const addGains = (
  by: Record<string, number>,
  more: Record<string, number>,
): Record<string, number> => {
  const all = { ...by };
  for (const [id, n] of Object.entries(more)) {
    const sum = (all[id] ?? 0) + n;
    if (sum) all[id] = sum;
    else delete all[id];
  }
  return all;
};

/** A passed floor's coins that came from cards, each with its own */
export const floorCoinsByCard = (
  parts: FloorCoinsParts,
  cards: OwnedCard[],
): Record<string, number> => {
  const by = addGains(
    {},
    {
      pocket: parts.words,
      [sourceCard(cards, "harvest")]: parts.longWords,
      [sourceCard(cards, "fastCoins")]: parts.fast,
      brokenClock: parts.steady,
    },
  );
  const paid = addGains(by, { [sourceCard(cards, "challengeCoins")]: parts.challenges });
  // (Codicia: what it adds to all of them)
  const plain =
    parts.climb + parts.beyond + parts.time + parts.perfect + parts.words +
    parts.longWords + parts.fast + parts.steady + parts.challenges;
  const greedy = cards.find((c) => computeEffects([c]).coinMultiplier > 1);
  return greedy ? addGains(paid, { [greedy.id]: parts.total - plain }) : paid;
};

/** What helps without giving points, seconds nor coins: how it helped */
const HELP: Record<string, "hints" | "bar" | "lives"> = {
  twoForOne: "hints",
  firstLook: "hints",
  surprise: "hints",
  compass: "hints",
  patron: "hints",
  target: "hints",
  push: "hints",
  spark: "bar",
  secondLife: "lives",
  clean: "lives",
};
export const cardHelp = (id: string): "hints" | "bar" | "lives" | "none" => HELP[id] ?? "none";

/** What gives time or coins, no points of its own. Games from before 30
 *  December 2026 didn't keep how much: said as it is, never "no points" (the
 *  user read it as a card that had done nothing) */
const GIVES: Record<string, "time" | "coins" | "both"> = {
  hourglass: "time",
  streak: "time",
  opening: "time",
  magnet: "time",
  kickoff: "time",
  calm: "time",
  lexioClock: "both",
  interest: "coins",
  wordForge: "coins",
  pocket: "coins",
  harvest: "coins",
  lexioGold: "coins",
  shortcut: "coins",
  collector: "coins",
};
/** The text for a card with nothing to count */
export const nothingLabel = (id: string, floors: FloorResult[]): string => {
  const gives = GIVES[id];
  if (!gives) return cardHelp(id);
  const kept = floors.some((f) => f.secondsBy || f.coinsBy);
  return kept ? "nothing" : `unknown.${gives}`;
};

/** The event's reward that gives points while it lasts */
const EVENT_IDS = ["hotFloor"];

export function cardGains(
  cards: OwnedCard[],
  floors: FloorResult[],
  score: Pick<ScoreBreakdown, "coins" | "noErrors">,
): Record<string, CardGain> {
  const e = computeEffects(cards);
  const gains: Record<string, CardGain> = {};
  for (const id of [...cards.map((c) => c.id), ...EVENT_IDS])
    gains[id] = { points: 0, seconds: 0, coins: CARD_BY_ID[id]?.coinsOnPick ?? 0 };
  const add = (id: string, key: keyof CardGain, n: number) => {
    if (gains[id]) gains[id][key] += n;
  };
  const passed = floorsPassed(floors);
  const climbing = cards
    .map((c) => ({ id: c.id, add: computeEffects([c]).climbMultiplierBonus * passed }))
    .filter((c) => c.add);

  for (const f of floors) {
    const mult = floorMultiplier(f, floors, e);
    const direct = addGains(addGains(f.pointsFrom?.cards ?? {}, f.pointsFrom?.extra ?? {}), f.cardBonusBy ?? {});
    for (const [id, n] of Object.entries(direct))
      add(id === "phoenix" ? sourceCard(cards, "phoenix") : id, "points", n * mult);
    if (f.perfect) add("perfectionist", "points", (f.perfection ?? 0) * mult);
    add("bet", "points", (f.bet ?? 0) * mult);
    const own = floorOwnPoints(f, e);
    for (const p of [...multiplierParts(cards, floors, f), ...climbing]) add(p.id, "points", p.add * own);
    for (const [id, n] of Object.entries(f.secondsBy ?? {})) add(id, "seconds", n);
    for (const [id, n] of Object.entries(f.coinsBy ?? {})) add(id, "coins", n);
  }

  // The coins left at the end count too, with the multiplier of then
  if (score.coins) {
    for (const p of [...multiplierParts(cards, floors), ...climbing]) add(p.id, "points", p.add * score.coins);
    const plain = score.coins / e.coinValueFactor;
    for (const c of cards) {
      const more = computeEffects([c]).coinValueFactor - 1;
      if (more) add(c.id, "points", plain * more * runMultiplier(floors, e));
    }
  }
  for (const g of Object.values(gains)) {
    g.points = Math.round(g.points * (score.noErrors ? NO_ERRORS_BONUS : 1));
    g.seconds = Math.round(g.seconds);
    g.coins = Math.round(g.coins);
  }
  return gains;
}
