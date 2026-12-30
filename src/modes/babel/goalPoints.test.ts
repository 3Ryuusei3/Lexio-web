import { describe, expect, it } from "vitest";

import { goalPoints, type FloorResult } from "./economy";

const floor = (points: number, extra?: Record<string, number>) =>
  ({ points, ...(extra ? { pointsFrom: { base: 0, cards: {}, extra } } : {}) }) as FloorResult;

describe("the points a floor made towards its goal", () => {
  it("leaves out what only counts for the run", () => {
    // 90 for the goal: MODO LEXIO gave 60 more, Fiebre LEXIO took 10
    expect(goalPoints(floor(140, { combo: 12, lexio: 60, fever: -10 }))).toBe(90);
    // Austero: its words count for the goal
    expect(goalPoints(floor(70, { austere: -20 }))).toBe(90);
  });

  it("is the floor's points when nothing else is known", () => {
    expect(goalPoints(floor(90))).toBe(90);
  });
});
