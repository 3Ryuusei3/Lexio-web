import { describe, expect, it } from "vitest";
import type { LevelResult } from "./engine";
import { finishMs, finishOf, runEase, runWhen, seenAt } from "./finish";

const result = (level: number, points: number) =>
  ({ level, words: 5, points, golden: 0, speed: 0, bonus: 0 }) as unknown as LevelResult;
const lane = { level: 4, results: [result(1, 100), result(2, 120), result(3, 180)] };

describe("SPRINT's last run", () => {
  it("has an arch per level started, in order, and the next one ahead", () => {
    const { end, gates, next } = finishOf(lane, 450, null);
    expect(gates.map((g) => g.level)).toEqual([2, 3, 4]);
    expect(gates.every((g, i) => g.at < end && g.at > (gates[i - 1]?.at ?? 0))).toBe(true);
    expect(next.level).toBe(5);
    expect(next.at).toBeGreaterThan(end);
  });

  it("stops clear of the last arch, even with nothing found after it", () => {
    const { end, gates } = finishOf(lane, 400, null);
    expect(end - gates[2].at).toBeGreaterThanOrEqual(0.3 - 1e-9);
  });

  it("doesn't start a level given up in the breather before it", () => {
    const { gates, next } = finishOf({ level: 3, results: lane.results }, 400, null);
    expect(gates.map((g) => g.level)).toEqual([2, 3]);
    expect(next.level).toBe(4);
  });

  it("runs past the flag only when the record is beaten", () => {
    for (let best = 10; best <= 900; best += 10) {
      const { end, gates, flag } = finishOf(lane, 450, { score: best, level: best > 450 ? 5 : 3 });
      expect(flag!.beaten).toBe(best < 450);
      if (best < 450) expect(flag!.at).toBeLessThan(end);
      else expect(flag!.at).toBeGreaterThan(end);
      // (never on top of an arch, unless there's no room at the very end)
      if (flag!.at < end - 0.25) expect(gates.every((g) => Math.abs(g.at - flag!.at) > 0.2)).toBe(true);
    }
  });

  it("puts the next arch and the flag in the order they were", () => {
    const later = finishOf(lane, 450, { score: 470, level: 5 });
    expect(later.next.at).toBeLessThan(later.flag!.at);
    const same = finishOf(lane, 450, { score: 470, level: 4 });
    expect(same.next.at).toBeGreaterThan(same.flag!.at);
  });

  it("tells when each point is reached", () => {
    expect(runEase(0)).toBe(0);
    expect(runEase(1)).toBe(1);
    for (const p of [0.05, 0.3, 0.5, 0.9]) expect(runEase(runWhen(p))).toBeCloseTo(p, 4);
    expect(finishMs(1)).toBeLessThan(finishMs(8));
    expect(finishMs(40)).toBe(2800);
  });

  it("sees things grow from the light to the tile's feet, and go", () => {
    const view = { eye: 300, foot: 700, far: 2 };
    expect(seenAt(0, view)).toEqual({ scale: 1, y: 0, opacity: 1 });
    expect(seenAt(1, view).scale).toBe(0.5);
    expect(seenAt(2.5, view).opacity).toBe(0);
    expect(seenAt(-0.5, view).opacity).toBe(0);
    expect(Number.isFinite(seenAt(-9, view).scale)).toBe(true);
  });
});
