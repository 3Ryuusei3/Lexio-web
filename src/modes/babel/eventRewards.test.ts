import { describe, expect, it } from "vitest";

import { eventRewards } from "./eventRewards";

const event = (item: string) => ({ type: "event", floor: 6, item });

describe("event rewards among your cards", () => {
  it("the ones that last, not the paths, the cards nor what's over at once", () => {
    const log = [{ type: "pick", floor: 1, id: "static" }, event("elite"), event("push"), event("alchemy"), event("tailwind")];
    expect(eventRewards(log, [])).toEqual([{ id: "push", floor: 7, tier: 2, used: false }]);
  });

  it("used once their floor or their shop is behind", () => {
    const used = (item: string, floors: number[]) => eventRewards([event(item)], floors.map((floor) => ({ floor })))[0].used;
    expect(used("hotFloor", [5, 6])).toBe(false);
    expect(used("hotFloor", [6, 7])).toBe(true);
    expect(used("discount", [7, 8, 9])).toBe(false);
    expect(used("discount", [9, 10])).toBe(true);
    expect(used("push", [9, 10])).toBe(false);
  });

  it("says the medal it came with", () => {
    expect(eventRewards([{ ...event("push"), tier: 3 }], [])[0].tier).toBe(3);
  });

  it("an old run without a log", () => {
    expect(eventRewards(undefined, [])).toEqual([]);
    expect(eventRewards([null, {}], [])).toEqual([]);
  });
});
