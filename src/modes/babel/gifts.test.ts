import { describe, expect, it } from "vitest";

import { giftKey, giftLayers, hintLayers, splitWrapped, WRAPPED_HINTS_SHARE } from "./gifts";
import { hintShare, shareOf, shareStep } from "../groupGoal";

const KEYS = Array.from({ length: 2000 }, (_, i) => `palabra${i}:${i % 5}`);

describe("BABEL's hints by the size of the group", () => {
  it("alone and in twos as always, fewer from three on", () => {
    expect([1, 2].map(hintShare)).toEqual([1, 1]);
    const shares = [2, 3, 4, 5, 6, 8].map(hintShare);
    expect([...shares].sort((a, b) => b - a)).toEqual(shares);
    expect(new Set(shares).size).toBe(shares.length);
    expect(shareOf(8, hintShare(5))).toBe(4);
    expect(shareOf(1, hintShare(8))).toBe(1);
    expect(shareOf(0, 1)).toBe(0);
  });

  it("given one by one, they add up to the share", () => {
    const given = (share: number) =>
      Array.from({ length: 20 }, (_, i) => shareStep(i, 1, share)).reduce((a, b) => a + b, 0);
    expect(given(1)).toBe(20);
    expect(given(0.5)).toBe(10);
    expect(given(0.3)).toBe(6);
  });
});

describe("presents", () => {
  it("in a group one tap is never enough, nor more than three needed", () => {
    expect(new Set(KEYS.map((k) => giftLayers(k)))).toEqual(new Set([1, 2, 3]));
    expect(new Set(KEYS.map((k) => giftLayers(k, 5)))).toEqual(new Set([2, 3]));
  });

  it("wraps its share of the hints", () => {
    const wrapped = KEYS.filter((k) => hintLayers(k, 5) > 0).length / KEYS.length;
    expect(Math.abs(wrapped - WRAPPED_HINTS_SHARE)).toBeLessThan(0.05);
  });

  it("opens with everyone's taps", () => {
    const h = { word: "casa", index: 1 };
    const two = () => 2;
    expect(splitWrapped([h], two, {}).wrapped).toEqual([{ ...h, left: 2, taps: 0 }]);
    expect(splitWrapped([h], two, { [giftKey(h)]: 1 }).wrapped[0].left).toBe(1);
    expect(splitWrapped([h], two, { [giftKey(h)]: 4 })).toEqual({ open: [h], wrapped: [] });
  });
});
