import type { BabelLogEntry, EventOption } from "../../store/useBabelStore";
import { BOSS_FLOOR } from "./floors";

/** Palabra de oro: what the golden word gives */
export const EVENT_GOLDEN_COINS = 3;
export const EVENT_GOLDEN_POINTS = 30;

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
      // (Piso en llamas: one floor; Rebajas: the shop before the boss)
      used: e.item === "hotFloor" ? passed(e.floor + 1) : e.item === "discount" ? passed(BOSS_FLOOR) : false,
    }));
}

/** Numbers of its text */
export const eventRewardParams = (r: Pick<EventReward, "floor">) => ({
  floor: r.floor,
  gc: EVENT_GOLDEN_COINS,
  gp: EVENT_GOLDEN_POINTS,
});
