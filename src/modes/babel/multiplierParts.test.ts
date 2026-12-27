import { describe, expect, it } from "vitest";

import { CARDS, computeEffects, type OwnedCard } from "./cards";
import { climbMultiplier, multiplierParts, type FloorResult } from "./economy";

const card = (id: string, since = 1, extra: Partial<OwnedCard> = {}): OwnedCard => ({
  id,
  upgraded: false,
  since,
  ...extra,
});
const sum = (parts: { add: number }[]) => parts.reduce((s, p) => s + p.add, 0);
const floorOf = (floor: number, pactMultiplier: number) =>
  ({ floor, points: 100, goal: 60, timeLeft: 10, coins: 3, pactMultiplier, timePoints: 0 }) as unknown as FloorResult;

describe("multiplierParts: they add up to the multiplier", () => {
  it("the run's now: pacts, crowns and the floors passed", () => {
    const cards = ["static", "glass", "vertigo", "relicCrown", "relicThorns"].map((id) => card(id));
    const floors = [1, 2, 3].map((f) => floorOf(f, 2));
    const e = computeEffects(cards);
    const parts = multiplierParts(cards, floors);
    expect(sum(parts)).toBeCloseTo(e.scoreMultiplier + climbMultiplier(floors, e), 5);
    expect(parts.map((p) => p.id)).toEqual(expect.arrayContaining(["base", "climb", "static", "relicThorns"]));
    expect(parts[0]).toEqual({ id: "base", add: 1 });
  });

  it("a floor's: only the cards taken before it; the lives' part is Corazón de piedra's", () => {
    const cards = [card("static", 1), card("stoneheart", 2), card("glass", 5)];
    const f = floorOf(5, 1 + 0.25 + 0.15);
    const parts = multiplierParts(cards, [f], f);
    expect(parts.find((p) => p.id === "glass")).toBeUndefined();
    expect(parts.find((p) => p.id === "stoneheart")?.add).toBeCloseTo(0.15, 5);
    expect(sum(parts)).toBeCloseTo(1.4 + climbMultiplier([f], computeEffects(cards)), 5);
  });

  it("any hand, Estandarte included", () => {
    const all = CARDS.filter((c) => c.kind !== "strategy").map((c) => c.id);
    for (let i = 0; i + 8 <= all.length; i += 4) {
      const cards = [...all.slice(i, i + 8), "emblem"].filter((id, k, a) => a.indexOf(id) === k).map((id) => card(id));
      const e = computeEffects(cards);
      expect(sum(multiplierParts(cards, []))).toBeCloseTo(e.scoreMultiplier, 5);
      // (nothing left without its card)
      expect(multiplierParts(cards, []).find((p) => p.id === "other")).toBeUndefined();
    }
  });
});
