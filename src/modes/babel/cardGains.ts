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
import type { EventReward } from "./eventRewards";
import { FLOORS, takenFloors } from "./floors";

export interface Gain {
  points: number;
  seconds: number;
  coins: number;
}
export interface CardGain extends Gain {
  /** The same, on each of the run's floors (as `floors`) */
  floors: Gain[];
}
export const NO_GAIN: CardGain = { points: 0, seconds: 0, coins: 0, floors: [] };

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

/** A run's cards, for their list and their windows: the run being played
 *  (`live`), one that has ended or one from the history */
export interface RunCards {
  cards: OwnedCard[];
  /** The event's rewards that go on, after the cards */
  events: EventReward[];
  floors: FloorResult[];
  score: Pick<ScoreBreakdown, "coins" | "noErrors">;
  /** The run's points: what each card's are a part of */
  total: number;
  /** Still being played: what they have given so far */
  live?: boolean;
}

/** One line of the list: a card or a reward of the event */
export interface CardRow {
  id: string;
  card?: OwnedCard;
  reward?: EventReward;
  gain: CardGain;
  /** The floor it was taken on (after it): the first, if there are more */
  floor: number | null;
  /** All of them (a crown from each elite floor) */
  taken: number[];
}
export type CardOrder = "points" | "floor";

/** The run's cards and rewards: the ones that gave most points first, or in
 *  the order they were taken */
export function cardRows(run: RunCards, order: CardOrder): CardRow[] {
  const gains = cardGains(run.cards, run.floors, run.score);
  const rows: CardRow[] = [
    ...run.cards.map((card) => ({ id: card.id, card, gain: gains[card.id] ?? NO_GAIN, floor: card.since ?? null, taken: takenFloors(card) })),
    ...run.events.map((reward) => ({
      id: reward.id as string,
      reward,
      gain: gains[reward.id] ?? NO_GAIN,
      floor: reward.floor - 1,
      taken: [reward.floor - 1],
    })),
  ];
  // (the sort keeps the order they were taken in for the ties)
  return rows.sort((a, b) =>
    order === "points" ? b.gain.points - a.gain.points : (a.floor ?? 0) - (b.floor ?? 0),
  );
}

/** Taken after the last floor played: it hasn't had its turn yet */
export const isUnplayed = (row: Pick<CardRow, "floor">, floors: FloorResult[]) =>
  !floors.some((f) => f.floor > (row.floor ?? 0));

/** Each floor's points in the score, with its multiplier */
const floorTotals = ({ cards, floors, score }: RunCards) => {
  const e = computeEffects(cards);
  return floors.map((f) => floorOwnPoints(f, e) * floorMultiplier(f, floors, e) * (score.noErrors ? NO_ERRORS_BONUS : 1));
};

/** What a card gave on each floor of the tower, in what it gives most of
 *  (points; if none, seconds or coins), and how much of the floor's points that was (%);
 *  null: nothing to draw */
export interface FloorBars {
  of: keyof Gain;
  bars: { key: string; floor: number; bonus: boolean; value: number; state: "before" | "played" | "ahead"; share: number }[];
}
export function floorBars(row: CardRow, run: RunCards): FloorBars | null {
  const { floors } = run;
  const of = (["points", "seconds", "coins"] as const).find((k) => row.gain.floors.some((g) => g[k]));
  if (!of) return null;
  const sum = (is: (f: FloorResult) => boolean) =>
    floors.reduce((n, f, i) => (is(f) ? n + (row.gain.floors[i]?.[of] ?? 0) : n), 0);
  const totals = floorTotals(run);
  const share = (value: number, is: (f: FloorResult) => boolean) => {
    const total = floors.reduce((n, f, i) => (is(f) ? n + totals[i] : n), 0);
    return of === "points" && total > 0 ? Math.round((value / total) * 100) : 0;
  };
  const last = Math.max(...floors.map((f) => f.floor));
  const bars: FloorBars["bars"] = [];
  for (let n = 1; n <= FLOORS; n++) {
    // (a floor played again with a life: both together)
    const own = (f: FloorResult) => f.floor === n && !f.bonus;
    const value = sum(own);
    bars.push({
      key: `${n}`,
      floor: n,
      bonus: false,
      value,
      state: n > last ? "ahead" : n <= (row.floor ?? 0) && !value ? "before" : "played",
      share: share(value, own),
    });
    // (the event's extra floor, after its own)
    const extra = (f: FloorResult) => f.floor === n && !!f.bonus;
    if (floors.some(extra))
      bars.push({ key: `${n}+`, floor: n, bonus: true, value: sum(extra), state: "played", share: share(sum(extra), extra) });
  }
  return { of, bars };
}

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
    gains[id] = {
      points: 0,
      seconds: 0,
      coins: CARD_BY_ID[id]?.coinsOnPick ?? 0,
      floors: floors.map(() => ({ points: 0, seconds: 0, coins: 0 })),
    };
  // (the floor being counted; at the end, none)
  let at = -1;
  const add = (id: string, key: keyof Gain, n: number) => {
    if (!gains[id]) return;
    gains[id][key] += n;
    if (at >= 0) gains[id].floors[at][key] += n;
  };
  const passed = floorsPassed(floors);
  const climbing = cards
    .map((c) => ({ id: c.id, add: computeEffects([c]).climbMultiplierBonus * passed }))
    .filter((c) => c.add);

  for (const f of floors) {
    at++;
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

  at = -1;

  // The coins left at the end count too, with the multiplier of then
  if (score.coins) {
    for (const p of [...multiplierParts(cards, floors), ...climbing]) add(p.id, "points", p.add * score.coins);
    const plain = score.coins / e.coinValueFactor;
    for (const c of cards) {
      const more = computeEffects([c]).coinValueFactor - 1;
      if (more) add(c.id, "points", plain * more * runMultiplier(floors, e));
    }
  }
  for (const g of Object.values(gains).flatMap((g): Gain[] => [g, ...g.floors])) {
    g.points = Math.round(g.points * (score.noErrors ? NO_ERRORS_BONUS : 1));
    g.seconds = Math.round(g.seconds);
    g.coins = Math.round(g.coins);
  }
  return gains;
}
