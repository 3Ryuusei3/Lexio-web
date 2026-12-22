import { describe, expect, it } from "vitest";
import { endLane, newLane, submitWord, type LaneCtx, type SprintBoard } from "./engine";
import { levelLog, versusLevels, withMiss } from "./history";

const words = ["aaab", "aabb", "abbb", "bbba", "bbaa", "baaa", "aaaab", "aaabb", "aabbb", "abbbb", "babab", "ababa"];
const board: SprintBoard = { word: "aaabbb", words };
const ctx: LaneCtx = { board, nextReadyAt: 0, letterPoints: { a: 1, b: 3 }, players: 1 };

describe("SPRINT rooms' history", () => {
  it("keeps a passed level: who found each word, when, and its points", () => {
    let lane = newLane(0);
    let before = lane;
    words.slice(0, 5).forEach((w, i) => {
      before = lane;
      lane = submitWord(lane, ctx, w, 1000 * (i + 1), i % 2 ? 8 : 7).lane;
    });
    expect(lane.phase).toBe("breather");
    expect(levelLog(board, before, lane, 5, 0, {})).toEqual({
      w: "aaabbb",
      n: 12,
      g: 5,
      p: { 7: ["aaab", "abbb", "bbaa"], 8: ["aabb", "bbba"] },
      ts: { 7: [1000, 3000, 5000], 8: [2000, 4000] },
      e: 5000,
      s: lane.banked,
    });
  });

  it("keeps the last level, unfinished, with the words tried", () => {
    const before = submitWord(newLane(0), ctx, "aaab", 2000).lane;
    const misses = withMiss(withMiss({}, 7, " BBBB "), 7, "bbbb");
    const log = levelLog(board, before, endLane(before, 9000), 5, 7, misses);
    expect(log).toMatchObject({ p: { 7: ["aaab"] }, x: { 7: ["bbbb"] }, e: 9000 });
    expect(log.s).toBeGreaterThan(0);
  });

  it("puts VERSUS's players together, board by board", () => {
    const l = (w: string, id: number, e: number) => ({ w, n: 12, g: 5, p: { [id]: ["a"] }, ts: { [id]: [1] }, e, s: e / 100 });
    expect(versusLevels({ 7: [l("uno", 7, 100), l("dos", 7, 200)], 8: [l("uno", 8, 300)] })).toEqual([
      { w: "uno", n: 12, g: 5, p: { 7: ["a"], 8: ["a"] }, ts: { 7: [1], 8: [1] }, es: { 7: 100, 8: 300 }, ps: { 7: 1, 8: 3 } },
      { w: "dos", n: 12, g: 5, p: { 7: ["a"] }, ts: { 7: [1] }, es: { 7: 200 }, ps: { 7: 2 } },
    ]);
  });
});
