import { describe, expect, it } from "vitest";

import { bulbPoints } from "./LexioBulbs";

describe("MODO LEXIO's bulbs", () => {
  it.each([
    [366, 393, 18, 1, 13.5],
    [1292, 700, 28, 3, 22],
    [230, 77, 14, 0.5, 13.5],
  ])("go evenly around a %ix%i box, in whole groups of colours", (w, h, r, inset, gap) => {
    const points = bulbPoints(w, h, r, inset, gap);
    expect(points.length % 2).toBe(0);
    points.forEach(([x, y], i) => {
      expect(x).toBeGreaterThanOrEqual(inset - 0.01);
      expect(x).toBeLessThanOrEqual(w - inset + 0.01);
      expect(y).toBeGreaterThanOrEqual(inset - 0.01);
      expect(y).toBeLessThanOrEqual(h - inset + 0.01);
      const [nx, ny] = points[(i + 1) % points.length];
      const apart = Math.hypot(nx - x, ny - y);
      expect(apart).toBeGreaterThan(gap * 0.8);
      expect(apart).toBeLessThan(gap * 1.15);
    });
  });
});
