import { describe, expect, it } from "vitest";

import { GROUP_GOAL_MAX, groupGoalDelta, groupTimeFactor, hintShare } from "./groupGoal";
import { arcadeObjectivePct, arcadeRoundTime } from "./arcade";
import { NO_ERA_EFFECTS, QUICK_HINTS, groupEffects, ruleParams } from "./arcade/eraRules";
import { BASE_EFFECTS } from "./babel/cards";
import { ELITE_GOAL, ELITE_GROUP_MAX, BOSS_FLOOR, eliteGoalFactor, floorGoalCap, floorObjective, floorTime } from "./babel/floors";
import { BOSS_LIFE_SHARE } from "./babel/bosses";

const SIZES = [1, 2, 3, 4, 5, 6, 7, 8, 12];

describe("how many play (INFINITO and BABEL)", () => {
  it("asks for more, gives less time and fewer letters to bigger groups; one and two as always", () => {
    expect([1, 2, 3, 4, 5, 6, 8].map(groupGoalDelta)).toEqual([-5, 0, 6, 10, 14, 17, 20]);
    expect([1, 2].map(groupTimeFactor)).toEqual([1, 1]);
    for (let i = 1; i < SIZES.length; i++) {
      expect(groupGoalDelta(SIZES[i])).toBeGreaterThanOrEqual(groupGoalDelta(SIZES[i - 1]));
      expect(groupTimeFactor(SIZES[i])).toBeLessThanOrEqual(groupTimeFactor(SIZES[i - 1]));
      expect(hintShare(SIZES[i])).toBeLessThanOrEqual(hintShare(SIZES[i - 1]));
    }
  });

  it("INFINITO: a shorter clock (the era's seconds whole) and a goal with a ceiling", () => {
    const fx = { ...NO_ERA_EFFECTS, extraSeconds: 8 };
    expect(arcadeRoundTime(1, 90, NO_ERA_EFFECTS, 1)).toBe(90);
    expect(arcadeRoundTime(1, 90, NO_ERA_EFFECTS, 5)).toBe(81);
    expect(arcadeRoundTime(1, 80, fx, 5)).toBe(80);
    for (const n of SIZES)
      for (let l = 1; l <= 60; l++)
        expect(arcadeObjectivePct(l, { ...NO_ERA_EFFECTS, thresholdExtra: 12 }, groupGoalDelta(n))).toBeLessThanOrEqual(GROUP_GOAL_MAX);
  });

  it("INFINITO: the same share of hints as BABEL, and the rules say it", () => {
    const era1 = { ...NO_ERA_EFFECTS, ...QUICK_HINTS };
    expect(groupEffects(era1, 2)).toBe(era1);
    expect(groupEffects(era1, 5)).toMatchObject({ startHints: 3, maxAutoHints: 4, wordsPerHint: 6 });
    // (none stays none)
    expect(groupEffects({ ...era1, startHints: 0 }, 8).startHints).toBe(0);
    expect(ruleParams(1)).toEqual({ n: 5, max: 2, words: 5 });
    expect(ruleParams(5)).toEqual({ n: 3, max: 1, words: 10 });
  });

  it("BABEL: the floors' goal, its cap in points and the clock; the boss, half", () => {
    const e = BASE_EFFECTS;
    expect(floorObjective(5, "easy", e, groupGoalDelta(5))).toBe(67);
    expect(floorObjective(9, "hard", e, groupGoalDelta(8))).toBeLessThanOrEqual(GROUP_GOAL_MAX);
    expect(floorObjective(BOSS_FLOOR, "easy", e, groupGoalDelta(1))).toBe(BOSS_LIFE_SHARE);
    expect(floorObjective(BOSS_FLOOR, "easy", e, groupGoalDelta(5))).toBe(BOSS_LIFE_SHARE + 7);
    // (a rich board asks a group for more too)
    expect(floorGoalCap(5, "easy", groupGoalDelta(1))).toBe(floorGoalCap(5, "easy"));
    expect(floorGoalCap(5, "easy", 14)).toBe(Math.round(92 * (67 / 53)));
    expect(floorTime(1, "easy", e, 0, 5)).toBe(72);
    // (what cards and carried seconds add stays whole)
    expect(floorTime(1, "easy", { ...e, timeBonus: 10 }, 5, 5)).toBe(87);
  });

  it("BABEL: an elite never asks a group for nearly the whole board", () => {
    expect([1, 2].map((n) => eliteGoalFactor(62, n))).toEqual([ELITE_GOAL, ELITE_GOAL]);
    for (const n of SIZES.slice(2))
      for (const floor of [4, 8])
        for (const d of ["easy", "medium", "hard"] as const) {
          const goal = floorObjective(floor, d, BASE_EFFECTS, groupGoalDelta(n));
          const elite = goal * eliteGoalFactor(goal, n);
          expect(elite).toBeGreaterThanOrEqual(goal);
          expect(elite).toBeLessThanOrEqual(Math.max(goal, ELITE_GROUP_MAX) + 1e-9);
        }
  });
});
