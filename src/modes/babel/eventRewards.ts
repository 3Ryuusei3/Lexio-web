import type { BabelLogEntry, EventOption, EventTier } from "../../store/useBabelStore";
import { BOSS_FLOOR } from "./floors";

/** Palabra de oro: what the golden word gives */
export const EVENT_GOLDEN_COINS = 3;
export const EVENT_GOLDEN_POINTS = 30;

/** What each reward gives with a normal test, bronze, silver and gold (see
 *  ./trial). Silver is what they gave before there was one (asked for by the
 *  user: normal, worse; bronze, a bit worse; gold, better) */
export const EVENT_POWER = {
  /** Piso dorado: seconds of the extra floor */
  bonus: [30, 40, 45, 60],
  /** Empujón: words that show letters, each floor… */
  push: [2, 3, 2, 4],
  /** …and how many letters each */
  pushLetters: [1, 1, 2, 2],
  /** Talón de Aquiles: % less life for the boss */
  bossWeak: [10, 15, 20, 30],
  /** Alquimia: points for each coin */
  alchemy: [4, 6, 8, 12],
  /** Piso en llamas: the next floor's words × this */
  hotFloor: [1.25, 1.4, 1.5, 2],
  /** Rebajas: % off in floor 9's shop */
  discount: [25, 40, 50, 75],
  /** Viento a favor: coins it takes or gives (gold: improved too) */
  windCoins: [-10, -5, 0, 10],
} as const;
/** The tier of a run from before the test (or without one): silver */
export const PLAIN_TIER: EventTier = 2;
export const eventPower = (reward: keyof typeof EVENT_POWER, tier: EventTier | undefined): number =>
  EVENT_POWER[reward][tier ?? PLAIN_TIER];

/** Talón de Aquiles: the boss's life × this */
export const bossLifeLeft = (tier: EventTier | undefined) => 1 - eventPower("bossWeak", tier) / 100;

/** The sign of each of the event's rewards */
export const EVENT_GLYPH: Record<EventOption, string> = {
  bonus: "bonus",
  grace: "evGrace",
  push: "evPush",
  bossWeak: "evBossWeak",
  alchemy: "evAlchemy",
  sacrifice: "evSacrifice",
  golden: "evGolden",
  hotFloor: "evHotFloor",
  discount: "evDiscount",
  tailwind: "tailwind",
  devilDeal: "evDeal",
};

/** Rewards that go on after the event: they are shown with the cards. (The
 *  others are over at once, or are cards already: Viento a favor, Trato del
 *  diablo, Sacrificio) */
const LASTING: readonly string[] = ["push", "bossWeak", "hotFloor", "discount", "grace", "golden"];

export interface EventReward {
  id: EventOption;
  /** The first floor it acts on */
  floor: number;
  tier: EventTier;
  /** It has done what it had to do */
  used: boolean;
}

/** The event's rewards a run has, from its log (so also in a room, in a saved
 *  run and in the history) and the floors it has passed */
export function eventRewards(log: unknown, floors: readonly { floor: number }[]): EventReward[] {
  if (!Array.isArray(log)) return [];
  const passed = (floor: number) => floors.some((f) => f.floor >= floor);
  return (log as BabelLogEntry[])
    .filter((e) => e?.type === "event" && LASTING.includes(e.item ?? ""))
    .map((e) => ({
      id: e.item as EventOption,
      floor: e.floor + 1,
      tier: (e.tier ?? PLAIN_TIER) as EventTier,
      // (Piso en llamas: one floor; Rebajas: the shop before the boss)
      used: e.item === "hotFloor" ? passed(e.floor + 1) : e.item === "discount" ? passed(BOSS_FLOOR) : false,
    }));
}

/** Which of a reward's texts goes with its tier: some change in more than a
 *  number */
export const eventDescKey = (id: EventOption, tier: EventTier) =>
  `babel.event.${id}.desc${
    id === "push" && tier < PLAIN_TIER
      ? "One"
      : (id === "tailwind" || id === "devilDeal") && tier !== PLAIN_TIER
        ? tier
        : ""
  }`;

/** Numbers of its text */
export const eventRewardParams = (r: { floor: number; tier: EventTier }, language = "es") => ({
  floor: r.floor,
  gc: EVENT_GOLDEN_COINS,
  gp: EVENT_GOLDEN_POINTS,
  wc: Math.abs(eventPower("windCoins", r.tier)),
  secs: eventPower("bonus", r.tier),
  words: eventPower("push", r.tier),
  pct: eventPower("bossWeak", r.tier),
  per: eventPower("alchemy", r.tier),
  x: eventPower("hotFloor", r.tier).toLocaleString(language),
  off: eventPower("discount", r.tier),
});
